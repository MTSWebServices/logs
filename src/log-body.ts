import {
    BadRequestException,
    createParamDecorator,
    type ExecutionContext,
    type RawBodyRequest,
    UnsupportedMediaTypeException,
} from "@nestjs/common";
import type { ErrorRequestHandler, Request } from "express";

export const MAX_LOG_BYTES = 100 * 1024;
const MAX_DEPTH = 10;
const MAX_FIELDS = 1000;

export type ClientLog = Record<string, unknown> & {
    message?: string;
    traceId?: string;
};

// Parser errors occur before Nest resolves controller parameters.
export const handleParserError: ErrorRequestHandler = (
    error,
    _req,
    res,
    next,
) => {
    const status: unknown = error.status;
    if (status !== 400 && status !== 413 && status !== 415) {
        next(error);
        return;
    }
    const messages = {
        400: "Invalid JSON body",
        413: "Log body exceeds 100 KiB",
        415: "Unsupported encoding or charset",
    };
    res.status(status).json({ statusCode: status, message: messages[status] });
};

function validateStructure(body: object) {
    let fields = 0;
    function visit(value: unknown, depth: number) {
        if (typeof value === "number" && !Number.isFinite(value)) {
            throw new BadRequestException("Numbers must be finite");
        }
        if (value === null || typeof value !== "object") return;
        if (depth > MAX_DEPTH) {
            throw new BadRequestException(
                `Maximum nesting depth is ${MAX_DEPTH}`,
            );
        }
        const children = Object.values(value);
        fields += children.length;
        if (fields > MAX_FIELDS) {
            throw new BadRequestException(
                `Maximum field count is ${MAX_FIELDS}`,
            );
        }
        for (const child of children) visit(child, depth + 1);
    }
    visit(body, 1);
}

export const LogBody = createParamDecorator(
    (_: unknown, ctx: ExecutionContext): ClientLog => {
        const req = ctx.switchToHttp().getRequest<RawBodyRequest<Request>>();
        if (!req.is("application/json")) {
            throw new UnsupportedMediaTypeException(
                "Expected application/json",
            );
        }
        const body: unknown = req.body;
        if (
            req.rawBody?.length === 0 ||
            !body ||
            typeof body !== "object" ||
            Array.isArray(body)
        ) {
            throw new BadRequestException("Expected a JSON object");
        }
        validateStructure(body);
        for (const key of ["message", "traceId"] as const) {
            if (
                Object.hasOwn(body, key) &&
                typeof Reflect.get(body, key) !== "string"
            ) {
                throw new BadRequestException(`${key} must be a string`);
            }
        }
        return body as ClientLog;
    },
);
