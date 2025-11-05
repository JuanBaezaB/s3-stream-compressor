import { build } from 'esbuild';
import { join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

await build({
  entryPoints: [join(__dirname, 'src/index.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'es2023',
  outfile: join(__dirname, 'dist/index.mjs'),
  sourcemap: true,
  minify: true,
  external: ['@aws-sdk/client-s3', '@aws-sdk/lib-storage'],
  banner: {
    js: 'import { createRequire } from "module"; const require = createRequire(import.meta.url);',
  },
});
