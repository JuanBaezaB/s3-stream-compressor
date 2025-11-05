import { jest } from '@jest/globals';
import type pino from 'pino';
import type { LoggerOptions } from 'pino';
import { Env } from '../config/env.js';
// NO importamos LoggerService aquí

// --- Definir tipo para el servicio ---
type LoggerServiceType = import('./logger.service.js').LoggerService;

// --- 1. Mockear la biblioteca 'pino' (CORREGIDO) ---

// Definimos solo los métodos que nos interesan
const mockLoggerMethods = {
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
  debug: jest.fn(),
};

// CORRECCIÓN: Hacemos un type assertion.
// Le decimos a TypeScript: "Trata este objeto (mockLoggerMethods)
// como si fuera un 'Logger' completo".
// El 'as unknown as ...' es la forma segura de hacer esto sin 'any'.
const mockLogger = mockLoggerMethods as unknown as ReturnType<typeof pino>;

// Tipamos 'jest.fn' directamente.
const mockPinoFunction = jest.fn<
  (options: Parameters<typeof pino>[0]) => ReturnType<typeof pino>
  // El error de la Línea 22 se corrige aquí,
  // porque 'mockLogger' ahora tiene el tipo correcto.
>(() => mockLogger);

// Adjuntamos 'stdTimeFunctions'
const mockPino = Object.assign(mockPinoFunction, {
  stdTimeFunctions: {
    isoTime: jest.fn(() => '2025-10-30T12:00:00Z'),
  },
});

jest.unstable_mockModule('pino', () => ({
  default: mockPino,
  Logger: {},
  LoggerOptions: {},
}));

// --- 2. Crear una configuración 'Env' simulada ---
const mockConfig: Env = {
  LOG_LEVEL: 'debug',
  ENVIRONMENT: 'development',
  AWS_S3_SECRET_KEY: 'test',
  AWS_S3_ACCESS_KEY: 'test',
  AWS_S3_BUCKET_REGION: 'test',
  AWS_S3_UPLOAD_QUEUE_SIZE: 2,
  AWS_S3_UPLOAD_PART_SIZE: 5 * 1024 * 1024,
  COMPRESS_ZLIB_LEVEL: 6,
  COMPRESS_MAX_CONCURRENCY_LIMIT: 10,
  PASS_THROUGH_HIGH_WATER_MARK: 2 * 1024 * 1024,
  isProd: () => false,
  isDev: () => true,
};

// --- 3. Suite de Pruebas ---
describe('LoggerService', () => {
  let LoggerService: new (config: Env) => LoggerServiceType;

  beforeEach(async () => {
    // 1. Resetear los mocks
    mockPinoFunction.mockReset();

    // El error de la Línea 63 se corrige aquí,
    // porque 'mockLogger' tiene el tipo correcto.
    mockPinoFunction.mockReturnValue(mockLogger);

    (mockPino.stdTimeFunctions.isoTime as jest.Mock).mockClear();

    // Reseteamos los mocks internos
    mockLoggerMethods.info.mockReset();
    mockLoggerMethods.error.mockReset();
    mockLoggerMethods.warn.mockReset();
    mockLoggerMethods.debug.mockReset();

    // 2. Resetear módulos
    jest.resetModules();

    // 3. Importar dinámicamente el servicio
    const module = await import('./logger.service.js');
    LoggerService = module.LoggerService;
  });

  test('debe crear una instancia de pino con las opciones correctas', () => {
    // Act
    new LoggerService(mockConfig);

    // Assert
    expect(mockPinoFunction).toHaveBeenCalledTimes(1);
    const callArgs = mockPinoFunction.mock.calls[0]?.[0] as
      | LoggerOptions
      | undefined;
    expect(callArgs).toBeDefined();

    expect(callArgs).toMatchObject({
      level: 'debug',
      timestamp: mockPino.stdTimeFunctions.isoTime,
    });

    expect(callArgs).toHaveProperty('formatters');
    if (
      callArgs &&
      callArgs.formatters &&
      typeof callArgs.formatters === 'object'
    ) {
      const formatters = callArgs.formatters;
      expect(formatters).toHaveProperty('level');
      if ('level' in formatters && typeof formatters.level === 'function') {
        // Verificar que la función funciona correctamente
        const result = formatters.level('info');
        expect(result).toEqual({ level: 'INFO' });
      }
    }
  });

  test('debe llamar a logger.info con el mensaje', () => {
    const service = new LoggerService(mockConfig);
    service.info('Test info');

    expect(mockLoggerMethods.info).toHaveBeenCalledTimes(1);
    expect(mockLoggerMethods.info).toHaveBeenCalledWith('Test info');
  });

  test('debe llamar a logger.warn con el mensaje', () => {
    const service = new LoggerService(mockConfig);
    service.warn('Test warn');

    expect(mockLoggerMethods.warn).toHaveBeenCalledTimes(1);
    expect(mockLoggerMethods.warn).toHaveBeenCalledWith('Test warn');
  });

  test('debe llamar a logger.debug con el mensaje', () => {
    const service = new LoggerService(mockConfig);
    service.debug('Test debug');

    expect(mockLoggerMethods.debug).toHaveBeenCalledTimes(1);
    expect(mockLoggerMethods.debug).toHaveBeenCalledWith('Test debug');
  });

  test('debe llamar a logger.debug cuando se llama a verbose', () => {
    const service = new LoggerService(mockConfig);
    service.verbose('Test verbose');

    expect(mockLoggerMethods.debug).toHaveBeenCalledTimes(1);
    expect(mockLoggerMethods.debug).toHaveBeenCalledWith('Test verbose');
    expect(mockLoggerMethods.info).not.toHaveBeenCalled();
  });

  test('debe llamar a logger.error con solo el mensaje si no hay excepción', () => {
    const service = new LoggerService(mockConfig);
    service.error('Test error message');

    expect(mockLoggerMethods.error).toHaveBeenCalledTimes(1);
    expect(mockLoggerMethods.error).toHaveBeenCalledWith('Test error message');
  });

  test('debe llamar a logger.error con el objeto de excepción y el mensaje', () => {
    const service = new LoggerService(mockConfig);
    const error = new Error('Something failed');
    error.stack = 'mock stack';

    service.error('Test error message', error);

    expect(mockLoggerMethods.error).toHaveBeenCalledTimes(1);
    expect(mockLoggerMethods.error).toHaveBeenCalledWith(
      {
        exception: error,
        stack: 'mock stack',
      },
      'Test error message',
    );
  });
});
