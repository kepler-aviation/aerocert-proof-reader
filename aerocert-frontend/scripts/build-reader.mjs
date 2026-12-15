import { build } from 'esbuild';
import { registrySettings } from './registries.mjs';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(process.cwd(), process.argv[2] || 'public');
const registries = registrySettings(process.env);
// A classic blob worker also runs on Chromium's opaque file origin.
const worker = await build({
  entryPoints: [fileURLToPath(import.meta.resolve('pdfjs-dist/build/pdf.worker.mjs'))],
  format: 'iife', target: 'es2022', write: false, minify: true, legalComments: 'inline',
});
const bundle = await build({
  absWorkingDir: root, entryPoints: ['src/reader/main.tsx'], bundle: true, write: false,
  format: 'iife', target: 'es2022', jsx: 'automatic', minify: true, legalComments: 'inline',
  // Normalize escaped Unicode in historical labels before esbuild counts
  // characters for minification. The decoded names must stay identical.
  plugins: [{
    name: 'canonical-labels',
    setup(context) {
      context.onLoad({ filter: /standardFieldLabels\.json$/ }, async ({ path }) => ({
        contents: JSON.stringify(JSON.parse(await readFile(path, 'utf8')), null, 2),
        loader: 'json',
      }));
    },
  }],
  define: {
    'import.meta.env': JSON.stringify(registries),
    'process.env.NODE_ENV': '"production"',
    PDF_WORKER_SOURCE: JSON.stringify(worker.outputFiles[0].text),
  },
});
const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/\r\n?/g, '\n');
const css = await readFile(resolve(root, 'src/reader/reader.css'), 'utf8');
const digest = text => createHash('sha256').update(text);
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest(script).digest('base64')}'; worker-src blob:; style-src 'unsafe-inline'; connect-src https: http://localhost:* http://127.0.0.1:*; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Proof reader · AeroCert</title><style>${css}</style></head>
<body><main id="reader"><p>Open this file in a current browser with JavaScript enabled.</p></main><script>${script}</script></body></html>\n`;
await mkdir(output, { recursive: true });
await writeFile(resolve(output, 'proof-reader.html'), html);
console.log(digest(html).digest('hex') + '  proof-reader.html');
