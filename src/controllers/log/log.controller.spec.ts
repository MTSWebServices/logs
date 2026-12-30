import { Test } from "@nestjs/testing";
import { LogController } from "./log.controller.js";
import { JsonLogger } from "../../services/json-logger.service.js";

describe("AppController", () => {
    let controller: LogController;

    beforeEach(async () => {
        const app = await Test.createTestingModule({
            controllers: [LogController],
            providers: [JsonLogger],
        }).compile();

        controller = app.get(LogController);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it.each([
        ["writeLog", 30],
        ["writeWarn", 40],
        ["writeError", 50],
        ["writeDebug", 20],
        ["writeVerbose", 10],
    ] as const)("%s writes a JSON log with level %i", (method, level) => {
        const output = vi.spyOn(console, "log").mockImplementation(() => {});
        controller[method](
            { message: "checkout", level: 0, service: "client", foo: "bar" },
            {
                "user-agent": "test-agent",
                "x-real-ip": "127.0.0.1",
                "x-trace-id": "trace-123",
            },
        );

        expect(output).toHaveBeenCalledOnce();
        expect(JSON.parse(output.mock.calls[0][0])).toEqual({
            message: "checkout",
            source: "browser",
            client: { userAgent: "test-agent", ip: "127.0.0.1" },
            data: { level: 0, service: "client", foo: "bar" },
            traceId: "trace-123",
            time: expect.any(Number),
            level,
            service: "front-logs",
        });
    });
});
