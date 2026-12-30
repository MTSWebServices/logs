import { useHttp } from "./use-http.js";

describe("Logs API (e2e)", () => {
    const http = useHttp();

    describe.each(["log", "logs"])("/%s", (prefix) => {
        it.each(["log", "warn", "error", "debug", "verbose"])(
            "POST /%s",
            async (level) => {
                await http()
                    .post(`/${prefix}/${level}`)
                    .send({ foo: "bar" })
                    .set("user-agent", "test-agent")
                    .set("x-real-ip", "127.0.0.1")
                    .set("x-trace-id", "trace-123")
                    .expect(201)
                    .expect("");
            },
        );
    });

    it.each(["live", "ready"])("GET /health/%s", async (probe) => {
        await http().get(`/health/${probe}`).expect(200, { status: "ok" });
    });

    it("GET /metrics exposes Prometheus metrics", async () => {
        await http()
            .get("/metrics")
            .expect(200)
            .expect(/# TYPE process_cpu_user_seconds_total counter/);
    });
});
