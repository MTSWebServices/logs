import { ServiceUnavailableException } from "@nestjs/common";
import { HealthController } from "./health.controller.js";

describe("HealthController", () => {
    it("stops reporting readiness but stays live during shutdown", () => {
        const controller = new HealthController();
        controller.beforeApplicationShutdown();

        expect(() => controller.ready()).toThrow(ServiceUnavailableException);
        expect(controller.live()).toEqual({ status: "ok" });
    });
});
