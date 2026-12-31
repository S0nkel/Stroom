// node shot.cjs <uit.png> <breedte> <hoogte> <wacht s> [js] [wacht2 s] [mobile]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs');
(async () => {
  const [out, w, h, t1, js, t2, mob] = process.argv.slice(2);
  const srv = http.createServer((q, r) => { const f = q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0].slice(1); try { const d = fs.readFileSync(__dirname + '/../dist/' + f); r.setHeader('content-type', f.endsWith('html') ? 'text/html' : 'application/octet-stream'); r.end(d); } catch { r.statusCode = 404; r.end(); } }).listen(0);
  const px = process.env.HTTPS_PROXY || process.env.https_proxy; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], ...(px ? { proxy: { server: px, bypass: 'localhost,127.0.0.1' } } : {}) });
  const p = await b.newPage({ viewport: { width: +w, height: +h }, hasTouch: !!mob, isMobile: !!mob, locale: 'nl-BE', timezoneId: 'Europe/Brussels' });
  p.on('console', m => /error|warn/.test(m.type()) && console.log(m.type(), m.text().slice(0, 600))); p.on('pageerror', e => console.log('PAGEERR', e.stack.slice(0, 600)));
  await p.goto('http://127.0.0.1:' + srv.address().port); await p.waitForTimeout(+t1 * 1000); if (js) { console.log(JSON.stringify(await p.evaluate(js))); await p.waitForTimeout((+t2 || 3) * 1000); }
  console.log(JSON.stringify(await p.evaluate(() => ({ t: S.time, v: S.v * 3.6, ap: S.ap, x: S.x, z: S.z, cars: __.V.cars.length, tiles: __.R.tiles.size, lights: __.R.lights.size, m: __.m && { d: __.m.d, c: __.m.e.cls, v: __.m.e.v }, rt: __.rt && [__.rt.d, __.rt.len, __.rt.off], q: W.queue.length, tri: W.r.info.render.triangles, calls: W.r.info.render.calls, loc: document.querySelector('#loc').textContent }))));
  await p.screenshot({ path: out }); await b.close(); srv.close();
})();
