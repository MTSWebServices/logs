import { Module } from "@nestjs/common";
import { PrometheusModule } from "@willsoto/nestjs-prometheus";
import { LogController } from "./controllers/log/log.controller.js";
import { HealthController } from "./controllers/health.controller.js";
import { JsonLogger } from "./services/json-logger.service.js";

@Module({
    imports: [PrometheusModule.register()],
    controllers: [LogController, HealthController],
    providers: [JsonLogger],
})
export class AppModule {}
