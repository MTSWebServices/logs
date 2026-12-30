import { JsonLogger, LogLevel } from "./json-logger.service.js";

describe("JsonLogger", () => {
    const logger = new JsonLogger();

    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
        vi.spyOn(Date, "now").mockReturnValue(1700000000000);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    function readLog() {
        const output = vi.mocked(console.log);
        expect(output).toHaveBeenCalledOnce();
        const [line] = output.mock.calls[0];
        expect(line).not.toMatch(/[\r\n]/);
        return JSON.parse(line);
    }

    it("uses defaults and omits the trace ID when no metadata is supplied", () => {
        logger.logClient(LogLevel.INFO, {}, {});
        expect(readLog()).toStrictEqual({
            message: "Client log",
            source: "browser",
            client: { userAgent: "not set", ip: "not set" },
            data: {},
            time: 1700000000000,
            level: 30,
            service: "front-logs",
        });
    });

    it.each([
        [{}, "body-id"],
        [{ "x-trace-id": "header-id" }, "header-id"],
    ] as const)("resolves traceId with headers %j", (headers, traceId) => {
        logger.logClient(LogLevel.INFO, { traceId: "body-id" }, headers);
        expect(readLog()).toMatchObject({ traceId });
    });

    it("keeps reserved names and nested values in data, not in server metadata", () => {
        const data = {
            source: "server",
            time: 0,
            level: 60,
            service: "client",
            client: { ip: "from-body" },
            data: { items: [null, true, { id: 42 }] },
        };
        const message =
            '\u041e\u0448\u0438\u0431\u043a\u0430\r\nline two\n"quoted"';
        logger.logClient(
            LogLevel.WARN,
            { message, traceId: "abc", ...data },
            {
                "x-real-ip": "127.0.0.1",
                "user-agent": "test",
            },
        );
        expect(readLog()).toStrictEqual({
            message,
            traceId: "abc",
            source: "browser",
            client: { ip: "127.0.0.1", userAgent: "test" },
            data,
            time: 1700000000000,
            level: 40,
            service: "front-logs",
        });
    });

    it.each([
        ["verbose", 10],
        ["debug", 20],
        ["log", 30],
        ["warn", 40],
        ["error", 50],
    ] as const)(
        "writes internal %s messages without browser metadata",
        (method, level) => {
            logger[method]("internal");
            expect(readLog()).toStrictEqual({
                message: "internal",
                time: 1700000000000,
                level,
                service: "front-logs",
            });
        },
    );
});
