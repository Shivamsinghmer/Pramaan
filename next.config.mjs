import { fileURLToPath } from 'node:url';

export default {
  turbopack: { root: fileURLToPath(new URL('.', import.meta.url)) },
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'tesseract.js-core'],
  outputFileTracingIncludes: { '/api/*': [
    './node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
    './node_modules/@tesseract.js-data/*/4.0.0_best_int/*.traineddata.gz',
  ] },
  outputFileTracingExcludes: { '/*': ['.env*', '.pramaan-data/**', 'work/**', 'outputs/**'] },
};
