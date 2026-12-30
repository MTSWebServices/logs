import {
    type BeforeApplicationShutdown,
    Controller,
    Get,
    ServiceUnavailableException,
} from "@nestjs/common";

@Controller("health")
export class HealthController implements BeforeApplicationShutdown {
    private stopping = false;

    @Get("live")
    live() {
        return { status: "ok" };
    }

    @Get("ready")
    ready() {
        if (this.stopping)
            throw new ServiceUnavailableException("Shutting down");
        return { status: "ok" };
    }

    beforeApplicationShutdown() {
        this.stopping = true;
    }
}
