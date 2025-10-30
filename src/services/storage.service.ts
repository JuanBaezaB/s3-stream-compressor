import {
  GetObjectCommand,
  GetObjectCommandOutput,
  HeadObjectCommand,
  HeadObjectCommandOutput,
  NoSuchKey,
  NotFound,
  S3Client,
  StorageClass,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { Readable } from 'node:stream';
import {
  FileArchivedError,
  FileNotFoundError,
  FileRestorationInProgressError,
  InvalidFileStreamError,
} from '../errors/index.js';

export class StorageService {
  constructor(private readonly client: S3Client) {}

  getObject(
    bucketName: string,
    key: string,
    signal: AbortSignal,
  ): Promise<GetObjectCommandOutput> {
    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    });
    return this.client.send(command, { abortSignal: signal });
  }

  headObject(
    bucketName: string,
    key: string,
    signal: AbortSignal,
  ): Promise<HeadObjectCommandOutput> {
    const command = new HeadObjectCommand({ Bucket: bucketName, Key: key });
    return this.client.send(command, { abortSignal: signal });
  }

  uploadObjectStream(
    bucketName: string,
    key: string,
    body: Readable,
    contentType: string,
    queueSize = 2,
    partSize = 5 * 1024 * 1024,
  ): Upload {
    return new Upload({
      client: this.client,
      params: {
        Bucket: bucketName,
        Key: key,
        Body: body,
        ContentType: contentType,
      },
      queueSize,
      partSize,
    });
  }

  async getReadableStream(
    bucketName: string,
    key: string,
    signal: AbortSignal,
  ): Promise<Readable> {
    let head: HeadObjectCommandOutput;

    try {
      head = await this.headObject(bucketName, key, signal);
    } catch (error) {
      if (error instanceof NotFound || error instanceof NoSuchKey) {
        throw new FileNotFoundError(key);
      }
      throw error;
    }

    const storageclass = head.StorageClass || StorageClass.STANDARD;
    const restore = head.Restore;
    const isRestored = restore?.includes('ongoing-request="false"');

    if (
      (storageclass === 'GLACIER' || storageclass === 'DEEP_ARCHIVE') &&
      !isRestored
    ) {
      const restoreInProgress = restore?.includes('ongoing-request="true"');
      if (restoreInProgress) {
        throw new FileRestorationInProgressError(key, storageclass);
      }
      throw new FileArchivedError(key, storageclass);
    }

    const object = await this.getObject(bucketName, key, signal);

    if (!object.Body || !(object.Body instanceof Readable)) {
      throw new InvalidFileStreamError(key);
    }

    return object.Body;
  }
}
