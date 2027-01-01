import { build } from 'esbuild'; import fs from 'fs';
const worker = { name: 'worker', setup(b) { b.onResolve({ filter: /^worker:/ }, a => ({ path: new URL('./src/' + a.path.slice(9), import.meta.url).pathname, namespace: 'w' })); b.onLoad({ filter: /.*/, namespace: 'w' }, async a => ({ contents: (await build({ entryPoints: [a.path], bundle: true, minify: true, write: false, format: 'iife' })).outputFiles[0].text, loader: 'text' })); } };
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, format: 'iife', plugins: [worker], loader: { '.json': 'json' }, target: 'es2022', legalComments: 'none' });
const font = s => `@font-face{font-family:Figtree;font-weight:300 900;font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(`node_modules/@fontsource-variable/figtree/files/figtree-${s}-wght-normal.woff2`).toString('base64')})}`;
const css = fs.readFileSync('node_modules/maplibre-gl/dist/maplibre-gl.css', 'utf8') + fs.readFileSync('src/style.css', 'utf8').replace('/*FONT*/', () => font('latin'));
fs.mkdirSync('dist', { recursive: true }); for (const f of ['belgie.bin', 'hoogte.bin', 'huizen.bin']) fs.copyFileSync(f, 'dist/' + f);
{ const ix = {}, L = []; let o = 0; for (const f of fs.readdirSync('stem').sort()) { const d = fs.readFileSync('stem/' + f); ix[f.slice(0, -4)] = [o, d.length]; L.push(d); o += d.length; } const j = Buffer.from(JSON.stringify(ix)), h = Buffer.alloc(4); h.writeUInt32LE(j.length); fs.writeFileSync('dist/stem.bin', Buffer.concat([h, j, ...L])); }
 fs.writeFileSync('dist/index.html', fs.readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => r.outputFiles[0].text.replace(/<\/script/g, '<\\/script'))); console.log((fs.statSync('dist/index.html').size / 1e6).toFixed(2), 'MB');

// één los bestand met alles erin, ook zonder website te openen
{ const b = f => fs.readFileSync('dist/' + f).toString('base64'); fs.writeFileSync('Stroom.html', fs.readFileSync('dist/index.html', 'utf8').replace('</div><script>', () => `</div><script type="text/plain" id="data">${b('belgie.bin')}</script><script type="text/plain" id="hoogte">${b('hoogte.bin')}</script><script type="text/plain" id="huizen">${b('huizen.bin')}</script><script type="text/plain" id="stem">${b('stem.bin')}</script><script>`)); console.log('los', (fs.statSync('Stroom.html').size / 1e6).toFixed(2), 'MB'); }

// de website voor GitHub Pages
fs.mkdirSync('docs', { recursive: true }); for (const f of ['index.html', 'belgie.bin', 'hoogte.bin', 'huizen.bin', 'stem.bin']) fs.copyFileSync('dist/' + f, 'docs/' + f); fs.writeFileSync('docs/.nojekyll', '');
