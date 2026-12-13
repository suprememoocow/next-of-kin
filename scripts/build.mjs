// Builds the two deliverables:
//   dist/nok-form.js          the embeddable widget (one minified IIFE file)
//   dist/apps-script/Code.js  the Google Apps Script backend, plus appsscript.json
import { build } from 'esbuild';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const banner = `/*! next-of-kin v${pkg.version} | MIT License */`;

// Apps Script only discovers top-level function declarations, so each entry
// point the platform or the custom menu calls gets a stub.
const APPS_SCRIPT_STUBS = {
  doPost: 'doPost(e)',
  doGet: 'doGet(e)',
  onOpen: 'onOpen(e)',
  setup: 'setup()',
  nokConfigure: 'menuConfigure()',
  nokSetup: 'menuSetup()',
  nokRemoveSuperseded: 'menuRemoveSuperseded()',
  nokDeleteMember: 'menuDeleteMember()',
  nokExportMember: 'menuExportMember()',
};

const stubs = Object.entries(APPS_SCRIPT_STUBS)
  .map(([name, call]) => {
    const param = call.includes('(e)') ? 'e' : '';
    return `function ${name}(${param}) { return NOK.${call}; }`;
  })
  .join('\n');

await mkdir('dist/apps-script', { recursive: true });

await Promise.all([
  build({
    entryPoints: ['src/widget/index.ts'],
    outfile: 'dist/nok-form.js',
    bundle: true,
    format: 'iife',
    target: ['es2020'],
    minify: true,
    sourcemap: true,
    banner: { js: banner },
    legalComments: 'inline',
  }),
  build({
    entryPoints: ['src/server/main.ts'],
    outfile: 'dist/apps-script/Code.js',
    bundle: true,
    format: 'iife',
    globalName: 'NOK',
    // Conservative target for the Apps Script V8 runtime.
    target: ['es2019'],
    minify: false,
    banner: { js: `${banner}\n// Generated file: edit src/server/*.ts and run \`npm run build\`.` },
    footer: { js: `\n// Apps Script entry points\n${stubs}\n` },
  }),
  copyFile('apps-script/appsscript.json', 'dist/apps-script/appsscript.json'),
]);

const widget = await readFile('dist/nok-form.js');
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`dist/nok-form.js          ${kb(widget.length)} (${kb(gzipSync(widget).length)} gzipped)`);
console.log(`dist/apps-script/Code.js  ${kb((await readFile('dist/apps-script/Code.js')).length)}`);
