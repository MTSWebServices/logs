import { Injectable, type LoggerService } from '@nestjs/common';
import type { IncomingHttpHeaders } from 'node:http';

export enum LogLevel {
  FATAL = 60,
  ERROR = 50,
  WARN = 40,
  INFO = 30,
  DEBUG = 20,
  TRACE = 10,
}

@Injectable()
export class JsonLogger implements LoggerService {
  logClient(level: LogLevel, body: object, headers: IncomingHttpHeaders) {
    this.writeJson('Client log', level, {
      ...body,
      userAgent: headers['user-agent'] ?? 'not set',
      userIp: headers['x-real-ip'] ?? 'not set',
      traceId: headers['x-trace-id'],
    });
  }

  log(message: unknown) {
    this.writeJson(message, LogLevel.INFO);
  }

  error(message: unknown) {
    this.writeJson(message, LogLevel.ERROR);
  }

  warn(message: unknown) {
    this.writeJson(message, LogLevel.WARN);
  }

  debug(message: unknown) {
    this.writeJson(message, LogLevel.DEBUG);
  }

  verbose(message: unknown) {
    this.writeJson(message, LogLevel.TRACE);
  }

  private writeJson(message: unknown, level: LogLevel, extraProps?: object) {
    console.log(
      JSON.stringify({
        message: String(message),
        ...extraProps,
        time: Date.now(),
        level,
        service: 'front-logs',
      }),
    );
  }
}
