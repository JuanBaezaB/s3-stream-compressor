import { AsyncZipDeflate, DeflateOptions, Zip } from 'fflate';
import { PassThrough, Readable } from 'node:stream';
import pLimit from 'p-limit';
import env from '../config/env.js';
import { CompressRequest, SourceFile } from '../dto/compress-request.dto.js';
import {
  FileArchivedError,
  FileNotFoundError,
  FileRestorationInProgressError,
  InvalidFileStreamError,
} from '../errors/index.js';
import { LoggerService } from '../logger/logger.service.js';
import { StorageService } from './storage.service.js';

export class CompressService {
  constructor(
    private readonly storageService: StorageService,
    private readonly loggerService: LoggerService,
  ) {}

  async compressAndUpload(request: CompressRequest): Promise<void> {
    const { output, sources } = request;
    const maxConcurrencyLimit = env.COMPRESS_MAX_CONCURRENCY_LIMIT;
    const highWaterMark = env.PASS_THROUGH_HIGH_WATER_MARK;
    const abortController = new AbortController();

    const limit = pLimit(maxConcurrencyLimit);
    const pass = new PassThrough({ highWaterMark });

    const zip: Zip = new Zip(async (err, chunk, final) => {
      if (err) {
        this.loggerService.error(
          'Error interno en fflate.Zip al generar el archivo ZIP:',
          err,
        );
        if (!pass.destroyed) pass.destroy(err);
        return;
      }

      if (chunk && !pass.destroyed) {
        if (!pass.write(chunk)) {
          await Promise.race([
            new Promise((r) => pass.once('drain', r)),
            new Promise((r) => pass.once('close', r)),
          ]);
        }
      }

      if (final) pass.end();
    });

    const upload = this.storageService.uploadObjectStream(
      output.bucket,
      output.key,
      pass,
      'application/zip',
      env.AWS_S3_UPLOAD_QUEUE_SIZE,
      env.AWS_S3_UPLOAD_PART_SIZE,
    );

    try {
      await Promise.all(
        sources.map((source) =>
          limit(async () => {
            await this.processSourceFile(
              source,
              zip,
              pass,
              abortController.signal,
            );
          }),
        ),
      );

      zip.end();
      await upload.done();
    } catch (error) {
      abortController.abort();
      if (!pass.destroyed) {
        pass.destroy(error);
      }
      await upload.abort();
      throw error;
    }
  }

  private async processSourceFile(
    source: SourceFile,
    zip: Zip,
    pass: PassThrough,
    signal: AbortSignal,
  ): Promise<void> {
    const compressLevel = env.COMPRESS_ZLIB_LEVEL as DeflateOptions['level'];
    let bodyStream: Readable;
    try {
      bodyStream = await this.storageService.getReadableStream(
        source.bucket,
        source.key,
        signal,
      );
    } catch (error) {
      if (
        error instanceof FileArchivedError ||
        error instanceof FileRestorationInProgressError ||
        error instanceof FileNotFoundError ||
        error instanceof InvalidFileStreamError
      ) {
        this.loggerService.error(error.message, error);
      } else {
        this.loggerService.error(
          `Error desconocido al obtener stream para: ${source.key}`,
          error,
        );
      }
      return;
    }

    const deflate = new AsyncZipDeflate(source.archivePath, {
      level: compressLevel,
    });

    zip.add(deflate);

    try {
      for await (const chunk of bodyStream) {
        if (signal.aborted || pass.destroyed) {
          this.loggerService.warn(
            `Stream 'pass' destruido, terminando stream prematuramente para ${source.key}`,
          );
          deflate.terminate();
          return;
        }
        deflate.push(chunk as Buffer, false);
      }
      deflate.push(new Uint8Array(0), true);
    } catch (error) {
      deflate.terminate();
      throw error;
    }
  }
}
