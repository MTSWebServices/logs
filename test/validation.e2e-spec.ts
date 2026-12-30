import { useHttp } from "./use-http.js";

describe("Log validation (e2e)", () => {
    const http = useHttp();

    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it.each([
        ["empty body", ""],
        ["malformed JSON", "{"],
        ["array", "[]"],
        ["null", "null"],
        ["string", '"text"'],
        ["number", "42"],
        ["boolean", "true"],
        ["non-string message", '{"message":42}'],
        ["non-string traceId", '{"traceId":null}'],
        ["non-finite number", '{"nested":[1e400]}'],
    ])("rejects %s without writing a log", async (_, body) => {
        const response = await http()
            .post("/logs/log")
            .type("json")
            .send(body)
            .expect(400);
        expect(response.body).toMatchObject({
            statusCode: 400,
            message: expect.any(String),
        });
        expect(console.log).not.toHaveBeenCalled();
    });

    it.each([
        "text/plain",
        "application/x-www-form-urlencoded",
        "application/json; charset=iso-8859-1",
    ])("rejects %s", async (type) => {
        await http()
            .post("/logs/log")
            .set("Content-Type", type)
            .send("{}")
            .expect(415);
        expect(console.log).not.toHaveBeenCalled();
    });

    it("rejects a missing content type on the legacy route", async () => {
        await http()
            .post("/log/warn")
            .send("{}")
            .unset("Content-Type")
            .expect(415);
        expect(console.log).not.toHaveBeenCalled();
    });

    it.each([{}, { context: { items: [null, 42, true, { id: "a" }] } }])(
        "accepts %j and preserves its data",
        async (body) => {
            await http().post("/logs/log").send(body).expect(201);
            expect(console.log).toHaveBeenCalledOnce();
            expect(
                JSON.parse(vi.mocked(console.log).mock.calls[0][0]),
            ).toMatchObject({
                source: "browser",
                message: "Client log",
                data: body,
            });
        },
    );

    // Count the root object as one level and the `items` key as one field.
    const nested = (depth: number) =>
        `{"items":${"[".repeat(depth - 1)}0${"]".repeat(depth - 1)}}`;
    const fields = (count: number) =>
        JSON.stringify({ items: Array(count - 1).fill(null) });
    const sized = (bytes: number) =>
        JSON.stringify({
            message: "a".repeat(bytes - Buffer.byteLength('{"message":""}')),
        });

    it.each([
        ["100 KiB", sized(102400), 201],
        ["100 KiB + 1 byte", sized(102401), 413],
        ["10 levels", nested(10), 201],
        ["11 levels", nested(11), 400],
        ["1000 fields", fields(1000), 201],
        ["1001 fields", fields(1001), 400],
    ] as const)("enforces the limit at %s", async (_, body, status) => {
        await http().post("/logs/log").type("json").send(body).expect(status);
        expect(console.log).toHaveBeenCalledTimes(status === 201 ? 1 : 0);
    });
});
