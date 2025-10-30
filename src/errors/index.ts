export class BaseError extends Error {
  constructor(message: string) {
    super(message);

    // Asigna el nombre de la clase
    this.name = new.target.name;

    // Restaura el prototipo para que 'instanceof' funcione
    Object.setPrototypeOf(this, new.target.prototype);

    // Captura el stack trace (si está disponible, como en V8/Node.js)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

/**
 * Se lanza cuando un archivo solicitado no se encuentra en el almacenamiento.
 */
export class FileNotFoundError extends BaseError {
  constructor(key: string) {
    super(`Archivo no encontrado: ${key}`);
  }
}

/**
 * Se lanza cuando un archivo está archivado (GLACIER/DEEP_ARCHIVE) y no ha sido restaurado.
 */
export class FileArchivedError extends BaseError {
  constructor(key: string, storageClass: string) {
    super(
      `Archivo ${key} está archivado en ${storageClass} y no está restaurado.`,
    );
  }
}

/**
 * Se lanza cuando un archivo archivado está actualmente en proceso de restauración.
 */
export class FileRestorationInProgressError extends BaseError {
  constructor(key: string, storageClass: string) {
    super(
      `Archivo ${key} está archivado en ${storageClass} y está en proceso de restauración.`,
    );
  }
}

/**
 * Se lanza cuando el cuerpo de un objeto de almacenamiento
 * no es un stream legible o está ausente.
 */
export class InvalidFileStreamError extends BaseError {
  constructor(key: string) {
    super(
      `No se pudo obtener el archivo ${key} o el cuerpo no es un stream legible`,
    );
  }
}
