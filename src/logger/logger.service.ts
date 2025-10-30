import pino, { Logger, LoggerOptions } from 'pino';
import { Env } from '../config/env.js';

export class LoggerService {
  private logger: Logger;

  constructor(config: Env) {
    const options: LoggerOptions = {
      level: config.LOG_LEVEL,
      timestamp: pino.stdTimeFunctions.isoTime,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: false,
          ignore: 'pid,hostname',
          singleLine: false,
        },
      },
    };
    this.logger = pino(options);
  }

  info(message: string): void {
    this.logger.info(message);
  }

  error(message: string, exception?: Error): void {
    if (exception) {
      this.logger.error(
        {
          exception: exception,
          stack: exception.stack,
        },
        message,
      );
    } else {
      this.logger.error(message);
    }
  }

  warn(message: string): void {
    this.logger.warn(message);
  }

  debug(message: string): void {
    this.logger.debug(message);
  }

  verbose(message: string): void {
    this.logger.debug(message);
  }
}
