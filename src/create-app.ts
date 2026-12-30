import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { handleParserError, MAX_LOG_BYTES } from "./log-body.js";
import { observeHttp } from "./metrics.js";
import { AppModule } from "./app.module.js";
import { JsonLogger } from "./services/json-logger.service.js";

export async function createApp() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
        bufferLogs: true,
        bodyParser: false,
        rawBody: true,
    });
    app.useLogger(app.get(JsonLogger));
    app.enableShutdownHooks();
    app.use(observeHttp);
    app.useBodyParser("json", { limit: MAX_LOG_BYTES });
    app.use(handleParserError);
    return app;
}
