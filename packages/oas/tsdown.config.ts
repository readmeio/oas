import fs from 'node:fs';
import path from 'node:path';

import { defineConfig } from 'tsdown';

import config from '../../tsdown.config.mts';

export default defineConfig(options => ({
  ...config,
  entry: [
    'src/analyzer/index.ts',
    'src/analyzer/types.ts',
    'src/extensions.ts',
    'src/index.ts',
    'src/operation/index.ts',
    'src/pruner/index.ts',
    'src/reducer/index.ts',
    'src/types.ts',
    'src/utils.ts',
  ],
  logLevel: options.watch ? 'info' : 'error',
  watch: options.watch,

  deps: {
    // `path-to-regexp` v9 is ESM-only, so it needs to be bundled into our CJS output rather
    // than left as an external `require()`. Without that, `require('oas')` would try to
    // `require()` an ESM package and blow up.
    alwaysBundle: ['path-to-regexp'],
  },

  hooks: {
    // `cjsDefault` only rewrites a declaration entry when its sole export is the default.
    // `src/index.ts` also re-exports a type, so the CJS `.d.cts` keeps `export { Oas as default }`
    // while the JavaScript is `module.exports = Oas`. Rewrite that entry so the two agree.
    // oxlint-disable-next-line unicorn/consistent-function-scoping
    'build:done': function rewriteCjsDefaultExport(ctx: { options: { cwd: string; outDir: string } }) {
      const file = path.resolve(ctx.options.cwd, ctx.options.outDir, 'index.d.cts');
      if (!fs.existsSync(file)) return;

      const source = fs.readFileSync(file, 'utf8');
      if (source.includes('export =')) return;

      const rewritten = source.replace(
        /export \{ (\w+) as default, type (\w+) \};/,
        '// @ts-ignore\nexport = $1;\nexport type { $2 };',
      );
      if (rewritten === source) {
        throw new Error(`Could not rewrite the CJS default export in ${file}`);
      }

      fs.writeFileSync(file, rewritten);
    },
  },
}));
