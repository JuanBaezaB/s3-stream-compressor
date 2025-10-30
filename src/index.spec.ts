import { jest } from '@jest/globals';
import { ZodError } from 'zod';
import type { CompressRequest } from './dto/compress-request.dto.js';
type HandlerFn = typeof import('./index.js').handler; // Tipo del handler sin usar any

// --- 1. QUITAR las definiciones de mocks de aquí ---
// const mockParse = jest.fn();
// const mockCompressAndUpload = jest.fn();
// const mockLoggerError = jest.fn();

// (Quitar todos los jest.unstable_mockModule de aquí)

// --- 3. Suite de Pruebas ---
describe('Handler (index.ts)', () => {
  const mockEvent: CompressRequest = {
    output: { bucket: 'test-out', key: 'output.zip' },
    sources: [
      {
        bucket: 'test-in',
        key: 'file1.txt',
        archivePath: 'files/file1.txt',
      },
    ],
  };

  let handler: HandlerFn;
  // --- 2. Declarar los mocks aquí ---
  let mockParse: jest.Mock;
  let mockCompressAndUpload: jest.Mock;
  let mockLoggerError: jest.Mock;

  beforeEach(async () => {
    // 1. Resetear el caché de todos los módulos
    jest.resetModules();

    // --- 2. CREAR NUEVAS INSTANCIAS de los mocks ---
    mockParse = jest.fn();
    mockCompressAndUpload = jest.fn();
    mockLoggerError = jest.fn();

    // --- 3. RE-REGISTRAR TODOS LOS MOCKS ---
    jest.unstable_mockModule('./config/env.js', () => ({
      default: {
        AWS_S3_BUCKET_REGION: 'us-east-1',
        AWS_S3_ACCESS_KEY: 'test-key',
        AWS_S3_SECRET_KEY: 'test-secret',
        LOG_LEVEL: 'info',
      },
    }));

    jest.unstable_mockModule('./dto/compress-request.dto.js', () => ({
      CompressRequestSchema: {
        parse: mockParse, // Apunta al NUEVO mock
      },
    }));

    jest.unstable_mockModule('@aws-sdk/client-s3', () => ({
      S3Client: jest.fn(() => ({})),
    }));

    jest.unstable_mockModule('./logger/logger.service.js', () => ({
      LoggerService: jest.fn(() => ({
        error: mockLoggerError, // Apunta al NUEVO mock
        info: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn(),
        verbose: jest.fn(),
      })),
    }));

    jest.unstable_mockModule('./services/storage.service.js', () => ({
      StorageService: jest.fn(() => ({})),
    }));

    jest.unstable_mockModule('./services/compress.service.js', () => ({
      CompressService: jest.fn(() => ({
        compressAndUpload: mockCompressAndUpload, // Apunta al NUEVO mock
      })),
    }));

    // 4. Re-importar el handler
    const module = await import('./index.js');
    handler = module.handler;
  });

  test('debe procesar exitosamente una solicitud válida', async () => {
    // Arrange
    mockParse.mockReturnValue(mockEvent);
    mockCompressAndUpload.mockImplementation(() => Promise.resolve());

    // Act
    const result = await handler(mockEvent);

    // Assert
    expect(mockParse).toHaveBeenCalledTimes(1);
    expect(mockParse).toHaveBeenCalledWith(mockEvent);
    expect(mockCompressAndUpload).toHaveBeenCalledTimes(1);
    expect(mockCompressAndUpload).toHaveBeenCalledWith(mockEvent);
    expect(mockLoggerError).not.toHaveBeenCalled();
    expect(result).toEqual(mockEvent);
  });

  test('debe capturar, loggear y relanzar un error de validación de Zod', async () => {
    // Arrange
    const validationError = new ZodError([]);
    mockParse.mockImplementation(() => {
      throw validationError;
    });

    // Act & Assert
    await expect(handler(mockEvent)).rejects.toMatchObject({
      name: 'ZodError',
    });

    expect(mockParse).toHaveBeenCalledTimes(1);
    expect(mockParse).toHaveBeenCalledWith(mockEvent);
    expect(mockCompressAndUpload).not.toHaveBeenCalled();
    expect(mockLoggerError).toHaveBeenCalledTimes(1);
    expect(mockLoggerError).toHaveBeenCalledWith(
      validationError.message,
      validationError,
    );
  });

  test('debe capturar, loggear y relanzar un error del CompressService', async () => {
    // Arrange
    mockParse.mockReturnValue(mockEvent);
    const serviceError = new Error('Error en S3');
    mockCompressAndUpload.mockImplementation(() => {
      throw serviceError;
    });

    // Act & Assert
    await expect(handler(mockEvent)).rejects.toThrow(serviceError);

    expect(mockParse).toHaveBeenCalledTimes(1);
    expect(mockCompressAndUpload).toHaveBeenCalledTimes(1);
    expect(mockCompressAndUpload).toHaveBeenCalledWith(mockEvent);
    expect(mockLoggerError).toHaveBeenCalledTimes(1);
    expect(mockLoggerError).toHaveBeenCalledWith(
      serviceError.message,
      serviceError,
    );
  });
});
