import { JsonLogger } from "../src/services/json-logger.service.js";
import { useHttp } from "./use-http.js";

describe("Prometheus metrics (e2e)", () => {
    const http = useHttp();

    async function scrape() {
        const { text } = await http().get("/metrics").expect(200);
        const samples = new Map<string, number>();
        for (const line of text.split("\n")) {
            if (!/^(logs_|http_)/.test(line)) continue;
            const [key, value] = line.split(" ");
            samples.set(key, Number(value));
        }
        return samples;
    }

    // Counters persist across requests. Compare scrapes instead of resetting the registry.
    async function measure(action: () => PromiseLike<unknown>) {
        const before = await scrape();
        await action();
        const after = await scrape();
        return (key: string) => (after.get(key) ?? 0) - (before.get(key) ?? 0);
    }

    it.each([
        ["/logs/log", "info"],
        ["/log/verbose", "trace"],
        ["/logs/debug", "debug"],
        ["/logs/warn", "warn"],
        ["/logs/error", "error"],
    ])(
        "counts %s as %s and records the UTF-8 body size",
        async (route, level) => {
            const body = JSON.stringify({ message: "caf\u00e9" });
            const delta = await measure(() =>
                http().post(route).type("json").send(body).expect(201),
            );
            expect(delta(`logs_received_total{level="${level}"}`)).toBe(1);
            expect(delta("logs_received_bytes_total")).toBe(
                Buffer.byteLength(body),
            );
            expect(delta("logs_payload_bytes_count")).toBe(1);
            expect(delta("logs_payload_bytes_sum")).toBe(
                Buffer.byteLength(body),
            );
            expect(
                delta(`http_requests_total{route="${route}",status="201"}`),
            ).toBe(1);
            expect(
                delta(`http_request_duration_seconds_count{route="${route}"}`),
            ).toBe(1);
        },
    );

    it.each([
        [400, "invalid_body", "json", "{"],
        [400, "invalid_body", "json", "[]"],
        [
            413,
            "too_large",
            "json",
            JSON.stringify({ message: "x".repeat(102400) }),
        ],
        [415, "unsupported_media_type", "text", "{}"],
    ] as const)(
        "records HTTP %i as %s without accepting the log",
        async (status, reason, type, body) => {
            const delta = await measure(() =>
                http().post("/logs/log").type(type).send(body).expect(status),
            );
            expect(delta(`logs_rejected_total{reason="${reason}"}`)).toBe(1);
            expect(
                delta(
                    `http_requests_total{route="/logs/log",status="${status}"}`,
                ),
            ).toBe(1);
            expect(delta('logs_received_total{level="info"}')).toBe(0);
            expect(delta("logs_received_bytes_total")).toBe(0);
            expect(delta("logs_payload_bytes_count")).toBe(0);
        },
    );

    it("counts a logger failure as rejected rather than accepted", async ({
        onTestFinished,
    }) => {
        const write = vi
            .spyOn(JsonLogger.prototype, "logClient")
            .mockImplementationOnce(() => {
                throw new Error("Log write failed");
            });
        onTestFinished(() => write.mockRestore());

        const delta = await measure(() =>
            http().post("/logs/log").send({}).expect(500),
        );
        expect(delta('logs_rejected_total{reason="other"}')).toBe(1);
        expect(delta('logs_received_total{level="info"}')).toBe(0);
        expect(delta("logs_received_bytes_total")).toBe(0);
    });

    it("groups unknown paths as other and excludes probes and scrapes from ingestion", async () => {
        const before = await scrape();
        await http().get("/health/live").expect(200);
        await http().get("/health/ready").expect(200);
        await http().post("/logs/unknown-path").send({}).expect(404);
        const after = await scrape();
        const key = 'http_requests_total{route="other",status="404"}';
        expect(after.get(key)).toBe((before.get(key) ?? 0) + 1);
        expect(
            [...after.keys()].some((name) => name.includes("unknown-path")),
        ).toBe(false);
        const logs = (samples: Map<string, number>) =>
            [...samples].filter(([name]) => name.startsWith("logs_"));
        expect(logs(after)).toEqual(logs(before));
    });
});
