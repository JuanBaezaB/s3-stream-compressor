import { z } from 'zod';

const envSchema = z.object({
  ENVIRONMENT: z.enum(['development', 'production']).default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  AWS_S3_SECRET_KEY: z.string(),
  AWS_S3_ACCESS_KEY: z.string(),
  AWS_S3_BUCKET_REGION: z.string(),
  AWS_S3_UPLOAD_QUEUE_SIZE: z.coerce.number().positive().default(2),
  AWS_S3_UPLOAD_PART_SIZE: z.coerce
    .number()
    .positive()
    .default(5 * 1024 * 1024),
  COMPRESS_ZLIB_LEVEL: z.coerce.number().int().min(0).max(9).default(6),
  COMPRESS_MAX_CONCURRENCY_LIMIT: z.coerce.number().positive().default(10),
  PASS_THROUGH_HIGH_WATER_MARK: z.coerce
    .number()
    .positive()
    .default(2 * 1024 * 1024),
});

const parsed = envSchema.parse(process.env);

const env = {
  ...parsed,
  isProd: () => parsed.ENVIRONMENT === 'production',
  isDev: () => parsed.ENVIRONMENT === 'development',
};

export type Env = typeof env;
export default env;
