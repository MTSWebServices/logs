import { Controller, Headers, Post } from "@nestjs/common";
import type { IncomingHttpHeaders } from "node:http";
import { type ClientLog, LogBody } from "../../log-body.js";
import { JsonLogger, LogLevel } from "../../services/json-logger.service.js";

@Controller(["log", "logs"])
export class LogController {
    constructor(private readonly appService: JsonLogger) {}

    @Post("log")
    writeLog(
        @LogBody() body: ClientLog,
        @Headers() headers: IncomingHttpHeaders,
    ) {
        this.appService.logClient(LogLevel.INFO, body, headers);
    }

    @Post("warn")
    writeWarn(
        @LogBody() body: ClientLog,
        @Headers() headers: IncomingHttpHeaders,
    ) {
        this.appService.logClient(LogLevel.WARN, body, headers);
    }

    @Post("error")
    writeError(
        @LogBody() body: ClientLog,
        @Headers() headers: IncomingHttpHeaders,
    ) {
        this.appService.logClient(LogLevel.ERROR, body, headers);
    }

    @Post("debug")
    writeDebug(
        @LogBody() body: ClientLog,
        @Headers() headers: IncomingHttpHeaders,
    ) {
        this.appService.logClient(LogLevel.DEBUG, body, headers);
    }

    @Post("verbose")
    writeVerbose(
        @LogBody() body: ClientLog,
        @Headers() headers: IncomingHttpHeaders,
    ) {
        this.appService.logClient(LogLevel.TRACE, body, headers);
    }
}
