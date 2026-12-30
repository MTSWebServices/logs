import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { createApp } from "../src/create-app.js";

export function useHttp() {
    let app: NestExpressApplication;

    beforeAll(async () => {
        app = await createApp();
        await app.init();
        return () => app.close();
    });

    return () => request(app.getHttpServer());
}
