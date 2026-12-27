/* Packs Privy's connect window into site/vendor/privy/.   npm install && npm run build */
import { build } from 'esbuild'; import fs from 'fs'; import path from 'path';
const here = import.meta.dirname, out = path.join(here, '../site/vendor/privy');
if (fs.existsSync(out)) for (const f of fs.readdirSync(out)) if (/\.js$/.test(f)) fs.unlinkSync(path.join(out, f));
const r = await build({ absWorkingDir: here, entryPoints: ['privy.js'], bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022', outdir: out, chunkNames: 'c-[hash]', metafile: true, platform: 'browser', legalComments: 'none', logLevel: 'warning', define: { 'process.env.NODE_ENV': '"production"', global: 'globalThis' } });
const o = r.metafile.outputs, first = new Set(), kb = (l) => Math.round([...l].reduce((a, k) => a + o[k].bytes, 0) / 1024), key = Object.keys(o).find((k) => k.endsWith('/privy.js'));
(function go(k) { if (first.has(k)) return; first.add(k); for (const i of o[k].imports) if (i.kind === 'import-statement') go(i.path); })(key);
console.log(`${Object.keys(o).length} files, ${kb(Object.keys(o))} KB; the window needs ${kb(first)} KB in ${first.size} files`);
