import { z } from 'zod';

export const SourceFileSchema = z.object({
  bucket: z.string().min(1, 'bucket is required'),
  key: z.string().min(1, 'key is required'),
  archivePath: z.string().min(1, 'archivePath is required'),
});

const OutputSchema = z.object({
  bucket: z.string().min(1, 'bucket de salida es requerido'),
  key: z.string().min(1, 'key de salida es requerido'),
});

export const CompressRequestSchema = z.object({
  output: OutputSchema,
  sources: z
    .array(SourceFileSchema)
    .min(1, 'Debe proporcionar al menos un archivo fuente'),
});

export type CompressRequest = z.infer<typeof CompressRequestSchema>;
export type SourceFile = z.infer<typeof SourceFileSchema>;
export type Output = z.infer<typeof OutputSchema>;
