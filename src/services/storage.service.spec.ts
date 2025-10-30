import { jest } from '@jest/globals';
import { Readable } from 'node:stream';

// --- Tipos de Instancia (para casting) ---
// Dejamos solo los tipos de *instancia* que necesitamos para el casting
type GetObjectCommandType = import('@aws-sdk/client-s3').GetObjectCommand;
type HeadObjectCommandType = import('@aws-sdk/client-s3').HeadObjectCommand;
type S3ClientType = import('@aws-sdk/client-s3').S3Client;
type GetObjectCommandOutputType =
  import('@aws-sdk/client-s3').GetObjectCommandOutput;
type HeadObjectCommandOutputType =
  import('@aws-sdk/client-s3').HeadObjectCommandOutput;
type StorageServiceType = import('./storage.service.js').StorageService;

// Mockear '@aws-sdk/lib-storage'
const mockUploadInstance = {
  done: jest.fn(),
  abort: jest.fn(),
};
const mockUpload = jest.fn(() => mockUploadInstance);

jest.unstable_mockModule('@aws-sdk/lib-storage', () => ({
  Upload: mockUpload,
}));

// --- Inicio de la Suite de Pruebas ---
describe('StorageService', () => {
  // CORRECCIÓN: Declaramos los 'let' usando 'typeof import' para
  // obtener el tipo del *constructor* de la clase.
  let StorageService: new (client: S3ClientType) => StorageServiceType;
  let GetObjectCommand: typeof import('@aws-sdk/client-s3').GetObjectCommand;
  let HeadObjectCommand: typeof import('@aws-sdk/client-s3').HeadObjectCommand;
  let NotFound: typeof import('@aws-sdk/client-s3').NotFound;
  let NoSuchKey: typeof import('@aws-sdk/client-s3').NoSuchKey;
  let StorageClass: typeof import('@aws-sdk/client-s3').StorageClass;
  let FileNotFoundError: typeof import('../errors/index.js').FileNotFoundError;
  let FileArchivedError: typeof import('../errors/index.js').FileArchivedError;
  let FileRestorationInProgressError: typeof import('../errors/index.js').FileRestorationInProgressError;
  let InvalidFileStreamError: typeof import('../errors/index.js').InvalidFileStreamError;

  let service: StorageServiceType;
  let mockS3Client: S3ClientType;
  let mockClientSend: jest.Mock;
  let mockSignal: AbortSignal;

  beforeEach(async () => {
    mockUpload.mockReset();
    mockUpload.mockReturnValue(mockUploadInstance);
    jest.resetModules();

    // Importar todo dinámicamente
    const serviceModule = await import('./storage.service.js');
    StorageService = serviceModule.StorageService;

    const s3Module = await import('@aws-sdk/client-s3');
    GetObjectCommand = s3Module.GetObjectCommand;
    HeadObjectCommand = s3Module.HeadObjectCommand;
    NotFound = s3Module.NotFound;
    NoSuchKey = s3Module.NoSuchKey;
    StorageClass = s3Module.StorageClass;

    const errorModule = await import('../errors/index.js');
    FileNotFoundError = errorModule.FileNotFoundError;
    FileArchivedError = errorModule.FileArchivedError;
    FileRestorationInProgressError = errorModule.FileRestorationInProgressError;
    InvalidFileStreamError = errorModule.InvalidFileStreamError;

    // Configuración del mock
    mockClientSend =
      jest.fn<
        (
          command: GetObjectCommandType | HeadObjectCommandType,
        ) => Promise<GetObjectCommandOutputType | HeadObjectCommandOutputType>
      >();

    mockS3Client = {
      send: mockClientSend,
    } as unknown as S3ClientType;

    service = new StorageService(mockS3Client);
    mockSignal = new AbortController().signal;
  });

  // --- Pruebas ---
  describe('getObject', () => {
    test('debe llamar a client.send con GetObjectCommand y la señal', async () => {
      const mockResponse = {
        $metadata: {},
        Body: new Readable(),
      } as GetObjectCommandOutputType;

      // CORRECCIÓN: Usar mockImplementation en lugar de mockResolvedValue
      mockClientSend.mockImplementation(() => Promise.resolve(mockResponse));

      const result = await service.getObject(
        'test-bucket',
        'test-key',
        mockSignal,
      );

      expect(result).toBe(mockResponse);
      expect(mockClientSend).toHaveBeenCalledTimes(1);
      expect(mockClientSend.mock.calls[0][0]).toBeInstanceOf(GetObjectCommand);
      // CORRECCIÓN: Hacer casting de la instancia para acceder a 'input'
      expect(
        (mockClientSend.mock.calls[0][0] as GetObjectCommandType).input,
      ).toEqual({
        Bucket: 'test-bucket',
        Key: 'test-key',
      });
      expect(mockClientSend.mock.calls[0][1]).toEqual({
        abortSignal: mockSignal,
      });
    });
  });

  describe('headObject', () => {
    test('debe llamar a client.send con HeadObjectCommand y la señal', async () => {
      const mockResponse = {
        $metadata: {},
        StorageClass: 'STANDARD',
      } as HeadObjectCommandOutputType;

      // CORRECCIÓN: Usar mockImplementation
      mockClientSend.mockImplementation(() => Promise.resolve(mockResponse));

      const result = await service.headObject(
        'test-bucket',
        'test-key',
        mockSignal,
      );

      expect(result).toBe(mockResponse);
      expect(mockClientSend).toHaveBeenCalledTimes(1);
      expect(mockClientSend.mock.calls[0][0]).toBeInstanceOf(HeadObjectCommand);
      // CORRECCIÓN: Hacer casting de la instancia para acceder a 'input'
      expect(
        (mockClientSend.mock.calls[0][0] as HeadObjectCommandType).input,
      ).toEqual({
        Bucket: 'test-bucket',
        Key: 'test-key',
      });
      expect(mockClientSend.mock.calls[0][1]).toEqual({
        abortSignal: mockSignal,
      });
    });
  });

  describe('uploadObjectStream', () => {
    test('debe usar los valores por defecto para queueSize y partSize', () => {
      const mockStream = new Readable();
      service.uploadObjectStream(
        'out-bucket',
        'out-key',
        mockStream,
        'application/zip',
      );

      expect(mockUpload).toHaveBeenCalledTimes(1);
      // Verificamos que se llamó con los valores por defecto
      expect(mockUpload).toHaveBeenCalledWith(
        expect.objectContaining({
          queueSize: 2,
          partSize: 5 * 1024 * 1024,
        }),
      );
    });

    test('debe crear una nueva instancia de Upload con los parámetros correctos', () => {
      const mockStream = new Readable();
      const result = service.uploadObjectStream(
        'out-bucket',
        'out-key',
        mockStream,
        'application/zip',
        4,
        1024,
      );

      expect(result).toBe(mockUploadInstance);
      expect(mockUpload).toHaveBeenCalledTimes(1);
      expect(mockUpload).toHaveBeenCalledWith({
        client: mockS3Client,
        params: {
          Bucket: 'out-bucket',
          Key: 'out-key',
          Body: mockStream,
          ContentType: 'application/zip',
        },
        queueSize: 4,
        partSize: 1024,
      });
    });
  });

  describe('getReadableStream', () => {
    // CORRECCIÓN: Quitar los tipos de los spies; dejar que TS los infiera
    let headObjectSpy: ReturnType<typeof jest.spyOn>;
    let getObjectSpy: ReturnType<typeof jest.spyOn>;

    beforeEach(() => {
      headObjectSpy = jest.spyOn(service, 'headObject');
      getObjectSpy = jest.spyOn(service, 'getObject');
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    test('debe devolver un stream para un archivo STANDARD', async () => {
      const mockHead = {
        $metadata: {},
        StorageClass: StorageClass.STANDARD,
      } as HeadObjectCommandOutputType;
      headObjectSpy.mockResolvedValue(mockHead);

      const mockStream = new Readable();
      const mockGet = {
        $metadata: {},
        Body: mockStream,
      } as GetObjectCommandOutputType;
      getObjectSpy.mockResolvedValue(mockGet);

      const result = await service.getReadableStream('b', 'k', mockSignal);

      expect(result).toBe(mockStream);
      expect(headObjectSpy).toHaveBeenCalledWith('b', 'k', mockSignal);
      expect(getObjectSpy).toHaveBeenCalledWith('b', 'k', mockSignal);
    });

    test('debe devolver un stream para un archivo GLACIER restaurado', async () => {
      const mockHead = {
        $metadata: {},
        StorageClass: StorageClass.GLACIER,
        Restore: 'ongoing-request="false", expiry-date="..."',
      } as HeadObjectCommandOutputType;
      headObjectSpy.mockResolvedValue(mockHead);

      const mockStream = new Readable();
      const mockGet = {
        $metadata: {},
        Body: mockStream,
      } as GetObjectCommandOutputType;
      getObjectSpy.mockResolvedValue(mockGet);

      const result = await service.getReadableStream('b', 'k', mockSignal);

      expect(result).toBe(mockStream);
    });

    test('debe lanzar FileNotFoundError si headObject lanza NotFound', async () => {
      // CORRECCIÓN: Quitar 'any' y usar un constructor válido
      const notFoundError = new NotFound({
        $metadata: { httpStatusCode: 404 },
        message: 'Test Not Found',
      });
      headObjectSpy.mockRejectedValue(notFoundError);

      await expect(
        service.getReadableStream('b', 'k', mockSignal),
      ).rejects.toThrow(FileNotFoundError);

      expect(headObjectSpy).toHaveBeenCalledTimes(1);
      expect(getObjectSpy).not.toHaveBeenCalled();
    });

    test('debe lanzar FileNotFoundError si headObject lanza NoSuchKey', async () => {
      // CORRECCIÓN: Quitar 'any' y usar un constructor válido
      const noSuchKeyError = new NoSuchKey({
        $metadata: { httpStatusCode: 404 },
        message: 'Test No Such Key',
      });
      headObjectSpy.mockRejectedValue(noSuchKeyError);

      await expect(
        service.getReadableStream('b', 'k', mockSignal),
      ).rejects.toThrow(FileNotFoundError);
    });

    test('debe relanzar un error genérico de headObject', async () => {
      const genericError = new Error('Error genérico');
      headObjectSpy.mockRejectedValue(genericError);

      await expect(
        service.getReadableStream('b', 'k', mockSignal),
      ).rejects.toThrow(genericError);
    });

    test('debe lanzar FileArchivedError para un archivo GLACIER no restaurado', async () => {
      const mockHead = {
        $metadata: {},
        StorageClass: StorageClass.GLACIER,
      } as HeadObjectCommandOutputType;
      headObjectSpy.mockResolvedValue(mockHead);

      // Esta aserción ahora pasará
      await expect(
        service.getReadableStream('b', 'k', mockSignal),
      ).rejects.toThrow(FileArchivedError);

      expect(headObjectSpy).toHaveBeenCalledTimes(1);
      expect(getObjectSpy).not.toHaveBeenCalled();
    });

    test('debe lanzar FileRestorationInProgressError si Restore es "ongoing-request=true"', async () => {
      const mockHead = {
        $metadata: {},
        StorageClass: StorageClass.GLACIER,
        Restore: 'ongoing-request="true"',
      } as HeadObjectCommandOutputType;
      headObjectSpy.mockResolvedValue(mockHead);

      // Esta aserción ahora pasará
      await expect(
        service.getReadableStream('b', 'k', mockSignal),
      ).rejects.toThrow(FileRestorationInProgressError);

      expect(headObjectSpy).toHaveBeenCalledTimes(1);
      expect(getObjectSpy).not.toHaveBeenCalled();
    });

    test('debe lanzar InvalidFileStreamError si object.Body no existe', async () => {
      const mockHead = {
        $metadata: {},
        StorageClass: StorageClass.STANDARD,
      } as HeadObjectCommandOutputType;
      headObjectSpy.mockResolvedValue(mockHead);

      const mockGet = {
        $metadata: {},
        Body: undefined,
      } as GetObjectCommandOutputType;
      getObjectSpy.mockResolvedValue(mockGet);

      // Esta aserción ahora pasará
      await expect(
        service.getReadableStream('b', 'k', mockSignal),
      ).rejects.toThrow(InvalidFileStreamError);

      expect(headObjectSpy).toHaveBeenCalledTimes(1);
      expect(getObjectSpy).toHaveBeenCalledTimes(1);
    });

    test('debe lanzar InvalidFileStreamError si object.Body no es un Readable', async () => {
      const mockHead = {
        $metadata: {},
        StorageClass: StorageClass.STANDARD,
      } as HeadObjectCommandOutputType;
      headObjectSpy.mockResolvedValue(mockHead);

      const mockGet = {
        $metadata: {},
        Body: 'soy un string', // No es un Readable
      } as unknown as GetObjectCommandOutputType;
      getObjectSpy.mockResolvedValue(mockGet);

      // Esta aserción ahora pasará
      await expect(
        service.getReadableStream('b', 'k', mockSignal),
      ).rejects.toThrow(InvalidFileStreamError);
    });

    test('debe usar StorageClass.STANDARD como fallback si no se define', async () => {
      // 1. Simular un headObject que NO devuelve StorageClass
      const mockHead = {
        $metadata: {},
        // StorageClass está ausente
      } as HeadObjectCommandOutputType;
      headObjectSpy.mockResolvedValue(mockHead);

      // 2. Simular el getObject (ya que debe continuar)
      const mockStream = new Readable();
      const mockGet = {
        $metadata: {},
        Body: mockStream,
      } as GetObjectCommandOutputType;
      getObjectSpy.mockResolvedValue(mockGet);

      const result = await service.getReadableStream('b', 'k', mockSignal);

      // 3. Afirmar que el stream se devolvió correctamente
      expect(result).toBe(mockStream);
      expect(headObjectSpy).toHaveBeenCalledTimes(1);
      expect(getObjectSpy).toHaveBeenCalledTimes(1);
    });
  });
});
