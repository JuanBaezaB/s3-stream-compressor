import { S3Client } from '@aws-sdk/client-s3';
import env from './config/env.js';
import {
  CompressRequest,
  CompressRequestSchema,
} from './dto/compress-request.dto.js';
import { LoggerService } from './logger/logger.service.js';
import { CompressService } from './services/compress.service.js';
import { StorageService } from './services/storage.service.js';

const s3Client = new S3Client({
  region: env.AWS_S3_BUCKET_REGION,
  credentials: {
    accessKeyId: env.AWS_S3_ACCESS_KEY,
    secretAccessKey: env.AWS_S3_SECRET_KEY,
  },
});

const loggerService = new LoggerService(env);
const storageService = new StorageService(s3Client);
const compressService = new CompressService(storageService, loggerService);

export const handler = async (
  event: CompressRequest,
): Promise<CompressRequest> => {
  try {
    const parsed: CompressRequest = CompressRequestSchema.parse(event);
    await compressService.compressAndUpload(parsed);
    return parsed;
  } catch (error) {
    loggerService.error(error.message, error);
    throw error;
  }
};
