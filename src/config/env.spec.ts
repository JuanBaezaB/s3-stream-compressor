import { jest } from '@jest/globals';
import { ZodError } from 'zod';
import type { Env } from './env.js';

const originalEnv = process.env;

beforeEach(() => {
  jest.resetModules();
  process.env = { ...originalEnv };
});

afterAll(() => {
  process.env = originalEnv;
});

describe('Configuración de Entorno (env.ts)', () => {
  let env: Env;
  const baseEnv = {
    AWS_S3_SECRET_KEY: 'test_secret',
    AWS_S3_ACCESS_KEY: 'test_access',
    AWS_S3_BUCKET_REGION: 'test_region',
  };

  test('debe cargar valores por defecto si no se proporcionan', async () => {
    process.env = {
      ...process.env,
      ...baseEnv,
    };
    env = (await import('./env.js')).default;

    expect(env.ENVIRONMENT).toBe('development');
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.AWS_S3_UPLOAD_QUEUE_SIZE).toBe(2);
    expect(env.AWS_S3_UPLOAD_PART_SIZE).toBe(5 * 1024 * 1024);
    expect(env.COMPRESS_ZLIB_LEVEL).toBe(6);
    expect(env.COMPRESS_MAX_CONCURRENCY_LIMIT).toBe(10);
    expect(env.PASS_THROUGH_HIGH_WATER_MARK).toBe(2 * 1024 * 1024);
  });

  test('debe sobrescribir los valores por defecto cuando se proporcionan', async () => {
    process.env = {
      ...process.env,
      ...baseEnv,
      ENVIRONMENT: 'production',
      LOG_LEVEL: 'error',
      COMPRESS_ZLIB_LEVEL: '9',
      AWS_S3_UPLOAD_QUEUE_SIZE: '5',
    };

    env = (await import('./env.js')).default;

    expect(env.ENVIRONMENT).toBe('production');
    expect(env.LOG_LEVEL).toBe('error');
    expect(env.COMPRESS_ZLIB_LEVEL).toBe(9);
    expect(env.AWS_S3_UPLOAD_QUEUE_SIZE).toBe(5);
  });

  test('debe fallar (lanzar ZodError) si falta una variable requerida', async () => {
    process.env = {
      ...process.env,
      AWS_S3_ACCESS_KEY: 'test_access',
      AWS_S3_BUCKET_REGION: 'test_region',
    };
    const importModule = async () => (await import('./env.js')).default;
    await expect(importModule).rejects.toThrow(ZodError);
  });

  test('debe fallar (lanzar ZodError) si una variable tiene un valor inválido', async () => {
    process.env = {
      ...process.env,
      ...baseEnv,
      LOG_LEVEL: 'fatal',
    };
    const importModule = async () => (await import('./env.js')).default;
    await expect(importModule).rejects.toThrow(ZodError);
  });

  test('debe fallar si un número (coerce) es inválido (ej. no positivo)', async () => {
    process.env = {
      ...process.env,
      ...baseEnv,
      COMPRESS_MAX_CONCURRENCY_LIMIT: '0',
    };
    const importModule = async () => (await import('./env.js')).default;

    await expect(importModule).rejects.toThrow(ZodError);
  });

  test('helpers isProd() y isDev() deben funcionar (dev)', async () => {
    process.env = {
      ...process.env,
      ...baseEnv,
      ENVIRONMENT: 'development',
    };

    env = (await import('./env.js')).default;

    expect(env.isDev()).toBe(true);
    expect(env.isProd()).toBe(false);
  });

  test('helpers isProd() y isDev() deben funcionar (prod)', async () => {
    // Arrange:
    process.env = {
      ...process.env,
      ...baseEnv,
      ENVIRONMENT: 'production',
    };

    env = (await import('./env.js')).default;

    expect(env.isDev()).toBe(false);
    expect(env.isProd()).toBe(true);
  });
});
