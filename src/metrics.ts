import { Counter, Histogram } from "@prometheus-io/client";
import type { RawBodyRequest } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

const received = new Counter({
    name: "logs_received_total",
    help: "Accepted client logs by severity.",
    labelNames: ["level"],
});
const rejected = new Counter({
    name: "logs_rejected_total",
    help: "Rejected log submissions by reason.",
    labelNames: ["reason"],
});
const bytes = new Counter({
    name: "logs_received_bytes_total",
    help: "Decoded request body bytes of accepted logs.",
});
const payload = new Histogram({
    name: "logs_payload_bytes",
    help: "Decoded request body size of accepted logs in bytes.",
    buckets: [128, 512, 1024, 4096, 16384, 65536, 102400],
});
const requests = new Counter({
    name: "http_requests_total",
    help: "Completed HTTP requests by route and status code.",
    labelNames: ["route", "status"],
});
const duration = new Histogram({
    name: "http_request_duration_seconds",
    help: "HTTP request duration including body parsing, in seconds.",
    labelNames: ["route"],
    buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 5],
});

const reasons: Record<number, string> = {
    400: "invalid_body",
    413: "too_large",
    415: "unsupported_media_type",
};

export function observeHttp(
    req: RawBodyRequest<Request>,
    res: Response,
    next: NextFunction,
) {
    // Only known paths may become labels, including on early parser failures.
    const path = req.path.toLowerCase().replace(/\/$/, "");
    const action = /^\/logs?\/(log|warn|error|debug|verbose)$/.exec(path)?.[1];
    const route =
        action || ["/metrics", "/health/live", "/health/ready"].includes(path)
            ? path
            : "other";
    const stop = duration.startTimer({ route });
    res.once("finish", () => {
        stop();
        const status = res.statusCode;
        requests.inc({ route, status });
        if (!action || req.method !== "POST") return;
        if (status >= 400) {
            rejected.inc({ reason: reasons[status] ?? "other" });
        } else if (status === 201) {
            const size = req.rawBody?.length ?? 0;
            const level =
                action === "log"
                    ? "info"
                    : action === "verbose"
                      ? "trace"
                      : action;
            received.inc({ level });
            bytes.inc(size);
            payload.observe(size);
        }
    });
    next();
}
