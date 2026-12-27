import { Body, Controller, Headers, Post } from '@nestjs/common';
import type { IncomingHttpHeaders } from 'node:http';
import { JsonLogger, LogLevel } from '../../services/json-logger.service.js';

@Controller(['log', 'logs'])
export class LogController {
  constructor(private readonly appService: JsonLogger) {}

  @Post('log')
  writeLog(@Body() body: object, @Headers() headers: IncomingHttpHeaders) {
    this.appService.logClient(LogLevel.INFO, body, headers);
  }

  @Post('warn')
  writeWarn(@Body() body: object, @Headers() headers: IncomingHttpHeaders) {
    this.appService.logClient(LogLevel.WARN, body, headers);
  }

  @Post('error')
  writeError(@Body() body: object, @Headers() headers: IncomingHttpHeaders) {
    this.appService.logClient(LogLevel.ERROR, body, headers);
  }

  @Post('debug')
  writeDebug(@Body() body: object, @Headers() headers: IncomingHttpHeaders) {
    this.appService.logClient(LogLevel.DEBUG, body, headers);
  }

  @Post('verbose')
  writeVerbose(@Body() body: object, @Headers() headers: IncomingHttpHeaders) {
    this.appService.logClient(LogLevel.TRACE, body, headers);
  }
}
