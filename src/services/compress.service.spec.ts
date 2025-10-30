import type { Upload } from '@aws-sdk/lib-storage';
import { jest } from '@jest/globals';
import { Duplex, Readable, Stream, Transform } from 'node:stream';

// --- Tipos para importaciones dinámicas ---
type CompressServiceType = import('./compress.service.js').CompressService;
type StorageServiceType = import('./storage.service.js').StorageService;
type LoggerServiceType = import('../logger/logger.service.js').LoggerService;
type CompressRequestType =
  import('../dto/compress-request.dto.js').CompressRequest;

// --- Mocks de Módulos (Nivel Superior) ---

// Mockear 'env'
jest.unstable_mockModule('../config/env.js', () => ({
  default: {
    COMPRESS_MAX_CONCURRENCY_LIMIT: 1,
    PASS_THROUGH_HIGH_WATER_MARK: 1024,
    AWS_S3_UPLOAD_QUEUE_SIZE: 2,
    AWS_S3_UPLOAD_PART_SIZE: 5 * 1024 * 1024,
    COMPRESS_ZLIB_LEVEL: 6,
  },
}));

// Mockear 'fflate'
const mockDeflateInstance = {
  push: jest.fn(),
  terminate: jest.fn(),
};
const mockZipInstance = {
  add: jest.fn(),
  end: jest.fn(),
};

// Definimos el tipo para el callback
type ZipCallback = (
  err: Error | null,
  chunk: Uint8Array | null,
  final: boolean,
) => Promise<void>;

let capturedZipCallback: ZipCallback;

const mockAsyncZipDeflate = jest.fn(() => mockDeflateInstance);

// FIX 2 (Error 2322): Tipamos explícitamente el parámetro 'callback'
const mockZip = jest.fn((callback: ZipCallback) => {
  capturedZipCallback = callback;
  return mockZipInstance;
});

jest.unstable_mockModule('fflate', () => ({
  Zip: mockZip,
  AsyncZipDeflate: mockAsyncZipDeflate,
}));

// --- CORRECCIÓN: Mockear 'node:stream' con una instancia de mock pura ---

const mockPassThroughInstance = {
  destroy: jest.fn(),
  end: jest.fn(),
  write: jest.fn(),
  on: jest.fn(),
  once: jest.fn(),
  destroyed: false,
};
const mockPassThrough = jest.fn(() => mockPassThroughInstance);

jest.unstable_mockModule('node:stream', () => {
  return {
    __esModule: true,
    Readable: Readable,
    PassThrough: mockPassThrough,
    Duplex: Duplex,
    Transform: Transform,
    Stream: Stream,
  };
});

// --- Helper para crear streams ---
function createMockStream(chunks: string[], errorOnRead?: Error): Readable {
  async function* generate() {
    for (const chunk of chunks) {
      yield chunk;
    }
    if (errorOnRead) {
      throw errorOnRead;
    }
  }
  return Readable.from(generate());
}

// --- Suite de Pruebas ---
describe('CompressService', () => {
  let CompressService: new (
    storage: StorageServiceType,
    logger: LoggerServiceType,
  ) => CompressServiceType;

  let FileNotFoundError: typeof import('../errors/index.js').FileNotFoundError;

  let service: CompressServiceType;
  let mockStorageService: jest.Mocked<StorageServiceType>;
  let mockLoggerService: jest.Mocked<LoggerServiceType>;
  let mockUpload: jest.Mocked<Upload>;
  let mockDestroy: jest.Mock;

  const mockRequest: CompressRequestType = {
    output: { bucket: 'out-bucket', key: 'out.zip' },
    sources: [
      {
        bucket: 'in-bucket',
        key: 'file1.txt',
        archivePath: 'files/file1.txt',
      },
    ],
  };

  beforeEach(async () => {
    // 1. Resetear mocks
    mockAsyncZipDeflate.mockClear();
    mockZip.mockClear();
    mockDeflateInstance.push.mockReset();
    mockDeflateInstance.terminate.mockReset();
    mockZipInstance.add.mockReset();
    mockZipInstance.end.mockReset();

    mockPassThrough.mockClear();
    mockDestroy = mockPassThroughInstance.destroy;
    mockDestroy.mockReset();
    mockPassThroughInstance.end.mockReset();
    mockPassThroughInstance.write.mockReset();
    mockPassThroughInstance.on.mockReset();
    mockPassThroughInstance.once.mockReset();
    mockPassThroughInstance.destroyed = false;

    // 2. Re-configurar mocks para la prueba

    // FIX 3 (Error no-unused-vars): Tipamos solo 'event'
    mockPassThroughInstance.on.mockImplementation((event: string) => {
      if (event === 'error') {
        // No-op para prevenir 'ERR_UNHANDLED_ERROR'
      }
      return mockPassThroughInstance;
    });

    // FIX 4 (Error no-explicit-any): Tipamos 'cb' como () => void
    mockPassThroughInstance.once.mockImplementation(
      (event: string, cb: () => void) => {
        if (event === 'drain') {
          cb();
        }
        return mockPassThroughInstance;
      },
    );

    mockPassThroughInstance.write.mockReturnValue(true);

    mockDestroy.mockImplementation(() => {
      mockPassThroughInstance.destroyed = true;
      return mockPassThroughInstance;
    });

    // 3. Crear mocks inyectables
    // (Usamos .mockImplementation para Promise<void>)
    mockUpload = {
      done: jest.fn().mockImplementation(() => Promise.resolve()),
      abort: jest.fn().mockImplementation(() => Promise.resolve()),
    } as unknown as jest.Mocked<Upload>;

    mockStorageService = {
      getReadableStream: jest.fn(),
      uploadObjectStream: jest.fn(() => mockUpload),
    } as unknown as jest.Mocked<StorageServiceType>;

    mockLoggerService = {
      info: jest.fn(),
      error: jest.fn(),
      warn: jest.fn(),
      debug: jest.fn(),
    } as unknown as jest.Mocked<LoggerServiceType>;

    // 4. Resetear módulos e importar
    jest.resetModules();
    const errorModule = await import('../errors/index.js');
    FileNotFoundError = errorModule.FileNotFoundError;
    const serviceModule = await import('./compress.service.js');
    CompressService = serviceModule.CompressService;

    // 5. Instanciar el servicio
    service = new CompressService(mockStorageService, mockLoggerService);
  });

  // --- Pruebas ---

  test('debe comprimir y subir un archivo exitosamente (happy path)', async () => {
    // Arrange
    const stream = createMockStream(['chunk1', 'chunk2']);
    mockStorageService.getReadableStream.mockResolvedValue(stream);

    // Act
    await service.compressAndUpload(mockRequest);

    // Assert
    expect(mockStorageService.uploadObjectStream).toHaveBeenCalledTimes(1);
    expect(mockStorageService.uploadObjectStream).toHaveBeenCalledWith(
      'out-bucket',
      'out.zip',
      mockPassThroughInstance,
      'application/zip',
      2,
      5 * 1024 * 1024,
    );
    expect(mockStorageService.getReadableStream).toHaveBeenCalledTimes(1);
    expect(mockDeflateInstance.push).toHaveBeenCalledTimes(3);
    expect(mockZipInstance.end).toHaveBeenCalledTimes(1);
    expect(mockUpload.done).toHaveBeenCalledTimes(1);
    expect(mockUpload.abort).not.toHaveBeenCalled();
  });

  test('debe loggear un error si getReadableStream falla, pero no debe lanzar error', async () => {
    // Arrange
    const fileError = new FileNotFoundError('file1.txt');
    mockStorageService.getReadableStream.mockRejectedValue(fileError);

    // Act
    await service.compressAndUpload(mockRequest);

    // Assert
    expect(mockLoggerService.error).toHaveBeenCalledWith(
      fileError.message,
      fileError,
    );
    expect(mockAsyncZipDeflate).not.toHaveBeenCalled();
    expect(mockZipInstance.end).toHaveBeenCalledTimes(1);
    expect(mockUpload.done).toHaveBeenCalledTimes(1);
    expect(mockUpload.abort).not.toHaveBeenCalled();
  });

  test('debe abortar la subida si la lectura del stream (for await) falla', async () => {
    // Arrange
    const readError = new Error('Error de lectura del stream');
    const stream = createMockStream([], readError);
    mockStorageService.getReadableStream.mockResolvedValue(stream);

    // Act & Assert
    await expect(service.compressAndUpload(mockRequest)).rejects.toThrow(
      readError,
    );

    // Assert de limpieza
    expect(mockDeflateInstance.terminate).toHaveBeenCalledTimes(1);
    expect(mockUpload.abort).toHaveBeenCalledTimes(1);
    expect(mockUpload.done).not.toHaveBeenCalled();
    expect(mockZipInstance.end).not.toHaveBeenCalled();
    expect(mockDestroy).toHaveBeenCalledWith(readError);
  });

  test('debe abortar la subida si el callback de Zip (fflate) da un error', async () => {
    // Arrange
    const stream = createMockStream(['chunk1']);
    mockStorageService.getReadableStream.mockResolvedValue(stream);

    const zipError = new Error('Error interno de fflate');
    const uploadDoneError = new Error(
      'Upload failed because stream was destroyed',
    );

    mockUpload.done.mockRejectedValue(uploadDoneError);

    // Act
    const promise = service.compressAndUpload(mockRequest);

    // ESTA LÍNEA EJECUTA EL CÓDIGO DE LA LÍNEA 36
    await capturedZipCallback(zipError, null, false);

    // Assert
    await expect(promise).rejects.toThrow(uploadDoneError);

    // ESTA ASERCIÓN VERIFICA LAS LÍNEAS 37-40
    expect(mockLoggerService.error).toHaveBeenCalledWith(
      'Error interno en fflate.Zip al generar el archivo ZIP:',
      zipError,
    );

    // ESTA ASERCIÓN VERIFICA LA LÍNEA 41
    expect(mockDestroy).toHaveBeenCalledWith(zipError);

    expect(mockUpload.abort).toHaveBeenCalledTimes(1);
    expect(mockUpload.done).toHaveBeenCalledTimes(1); // Se intentó llamar
  });

  test('debe loggear un error desconocido si getReadableStream falla con un error genérico', async () => {
    // Arrange
    const genericError = new Error('Error genérico de S3');
    mockStorageService.getReadableStream.mockRejectedValue(genericError);

    // Act
    await service.compressAndUpload(mockRequest);

    // Assert
    // 1. Verifica que se llamó al logger con el mensaje de error desconocido
    expect(mockLoggerService.error).toHaveBeenCalledTimes(1);
    expect(mockLoggerService.error).toHaveBeenCalledWith(
      `Error desconocido al obtener stream para: ${mockRequest.sources[0].key}`,
      genericError,
    );

    // 2. Verifica que la compresión continuó y finalizó (creando un zip vacío)
    expect(mockAsyncZipDeflate).not.toHaveBeenCalled(); // No se añadió el archivo
    expect(mockZipInstance.end).toHaveBeenCalledTimes(1); // Se finalizó el zip
    expect(mockUpload.done).toHaveBeenCalledTimes(1); // Se completó la subida
    expect(mockUpload.abort).not.toHaveBeenCalled();
  });

  test('debe manejar la contrapresión (backpressure) si pass.write retorna false', async () => {
    // Arrange
    const chunk = new Uint8Array([1, 2, 3]);

    // 1. Simulamos que 'pass.write' retorna 'false' (hay contrapresión)
    mockPassThroughInstance.write.mockReturnValue(false);

    // (Recordemos que nuestro mock de 'once' ya simula el 'drain' inmediatamente)

    // Act
    // 2. Invocamos el callback de Zip manualmente
    //    (No necesitamos 'await service.compressAndUpload' aquí)
    await capturedZipCallback(null, chunk, false);

    // Assert
    // 3. Verificamos que se intentó escribir
    expect(mockPassThroughInstance.write).toHaveBeenCalledWith(chunk);

    // 4. Verificamos que el código esperó al evento 'drain'
    expect(mockPassThroughInstance.once).toHaveBeenCalledWith(
      'drain',
      expect.any(Function),
    );
  });

  test('debe llamar a pass.end() cuando el callback de Zip recibe la señal final', async () => {
    // Arrange
    // No necesitamos un servicio real, solo necesitamos
    // invocar el callback capturado.

    // Act
    // Simulamos la llamada final de fflate:
    // sin error, sin chunk, pero 'final' es true.
    await capturedZipCallback(null, null, true);

    // Assert
    // Verificamos que se llamó a .end() en el stream PassThrough
    expect(mockPassThroughInstance.end).toHaveBeenCalledTimes(1);
    expect(mockPassThroughInstance.write).not.toHaveBeenCalled();
    expect(mockLoggerService.error).not.toHaveBeenCalled();
  });

  test('debe escribir chunks en pass (sin contrapresión) cuando el callback de Zip los emite', async () => {
    // Arrange
    const chunk = new Uint8Array([1, 2, 3, 4, 5]);

    // 1. Aseguramos que 'pass.write' retorna 'true' (sin contrapresión)
    //    (Esto ya estaba configurado en el beforeEach)
    mockPassThroughInstance.write.mockReturnValue(true);

    // Act
    // 2. Invocamos el callback de Zip con un chunk
    await capturedZipCallback(null, chunk, false);

    // Assert
    // 3. Verificamos que el chunk se escribió en el stream
    expect(mockPassThroughInstance.write).toHaveBeenCalledTimes(1);
    expect(mockPassThroughInstance.write).toHaveBeenCalledWith(chunk);

    // 4. Verificamos que NO se esperó a 'drain' (porque no hubo contrapresión)
    expect(mockPassThroughInstance.once).not.toHaveBeenCalledWith(
      'drain',
      expect.any(Function),
    );

    // 5. Verificamos que no se llamó a end() ni hubo errores
    expect(mockPassThroughInstance.end).not.toHaveBeenCalled();
    expect(mockLoggerService.error).not.toHaveBeenCalled();
  });
});
