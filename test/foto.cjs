// node foto.cjs <map> '<json: [{n,lon,lat,h,pre,wacht}]>' [b] [h] [mob] : foto's op vaste plaatsen, wacht tot alles geladen is
const { chromium } = require('playwright'), http = require('http'), fs = require('fs');
(async () => {
  const [dir, js, w = 1200, h = 700, mob] = process.argv.slice(2);
  const srv = http.createServer((q, r) => { const f = q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0].slice(1); try { const d = fs.readFileSync(__dirname + '/../dist/' + f); r.setHeader('content-type', f.endsWith('html') ? 'text/html' : 'application/octet-stream'); r.end(d); } catch { r.statusCode = 404; r.end(); } }).listen(0);
  const px = process.env.HTTPS_PROXY || process.env.https_proxy, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], ...(px ? { proxy: { server: px, bypass: 'localhost,127.0.0.1' } } : {}) });
  const p = await b.newPage({ viewport: { width: +w, height: +h }, hasTouch: !!mob, isMobile: !!mob, locale: 'nl-BE', timezoneId: 'Europe/Brussels' }); const S0 = new Set();
  p.on('console', m => { const t = m.text(); if (!/error|warn/.test(m.type()) || /ReadPixels|useProgram/.test(t)) return; const k = t.slice(0, 80); if (S0.has(k)) return; S0.add(k); console.log(m.type(), t.slice(0, 1500)); }); p.on('pageerror', e => console.log('PAGEERR', e.stack.slice(0, 700)));
  const L = JSON.parse(js), a = L[0]; await p.addInitScript(o => { if (!localStorage.getItem('stroom-cfg2')) { const W = 40075016.686 * Math.cos(50.5 * Math.PI / 180), s = Math.sin(o.lat * Math.PI / 180); localStorage.setItem('stroom-pos', JSON.stringify({ x: (o.lon + 180) / 360 * W, z: (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * W, h: 0 })); localStorage.setItem('stroom-cfg2', JSON.stringify({ licht: 'dag', weer: 'droog', ...o.cfg })); } }, a);
  await p.goto('http://127.0.0.1:' + srv.address().port); await p.waitForFunction(() => window.W && window.K && !S.snap, null, { timeout: 60000 });
  for (const [i, q] of L.entries()) {
    if (i) await p.evaluate(q => __.teleport(q.lon, q.lat), q); await p.evaluate(q => { __.layout(q.lay || 'rijden'); if (q.h != null) window.H0 = q.h * Math.PI / 180; window.lk0 = 1; }, q);
    const t0 = Date.now(); await p.waitForFunction(() => !S.snap && [...W.tiles.values()].filter(t => t.st === 'ok').length >= 9 && !W.queue.length && W.tiles.get(Math.floor(S.x / 1555.8184) + '/' + Math.floor(S.z / 1555.8184))?.z >= (W.foto || 0) && ![...W.tiles.values()].some(t => t.vraag), null, { timeout: q.max || 60000 }).catch(() => console.log('niet alles geladen'));
    if (q.h != null) await p.evaluate(() => { const m = __.R.match(S.x, S.z, H0, { r: 40, min: 3, y: S.y }); if (m) { S.h = __.R.head(m.e, m.fwd); const o = __.R.laneOff(m.e); S.x = m.x + Math.cos(S.h) * o; S.z = m.z + Math.sin(S.h) * o; W.snap = true; W.pt = 0; } });
    if (q.pre) console.log(q.n, 'pre', JSON.stringify(await p.evaluate(q.pre))); await p.waitForTimeout((q.wacht || 1.5) * 1000); await p.screenshot({ path: `${dir}/${q.n}.png` }); { const u = await p.evaluate(() => { const d = window.DU; window.DU = null; return d; }); if (u) fs.writeFileSync(`${dir}/${q.n}_d.jpg`, Buffer.from(u.split(',')[1], 'base64')); }
    console.log(q.n, Date.now() - t0, 'ms', JSON.stringify(await p.evaluate(() => ({ y: +S.y?.toFixed(1), v: +(S.v * 3.6).toFixed(0), cars: __.V.cars.length, tri: W.r.info.render.triangles, calls: W.r.info.render.calls, loc: document.querySelector('#loc').textContent, borden: W.borden.p.count, licht: W.lichten.p.count, los: W.losM.size, stil: W.stil.m.map(m => m.count), rood: __.info.waarom }))));
  }
  await b.close(); srv.close();
})().catch(e => { console.log('FOUT', e.message.slice(0, 400)); process.exit(1); });
