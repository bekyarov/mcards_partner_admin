import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, '..');
const outputDirectory = join(repositoryRoot, 'docs/assets');

mkdirSync(outputDirectory, { recursive: true });

await build({
  entryPoints: [join(scriptDirectory, 'static-doc-flow-viewer.jsx')],
  bundle: true,
  outdir: outputDirectory,
  entryNames: 'flow-viewer',
  assetNames: 'flow-viewer-[hash]',
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  logLevel: 'info',
});
