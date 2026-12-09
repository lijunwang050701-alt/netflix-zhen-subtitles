// Simulates Shadowrocket ($request/$httpClient/$done), a Netflix indexed-WebVTT range server
// and Google translate, then checks the bundle's responses.
// Usage: node harness.cjs /path/to/Netflix.ZhEn.bundle.js
'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const code = fs.readFileSync(process.argv[2], 'utf8');
const SUB_URL = 'https://ipv4-c001-nyc001-ix.1.oca.nflxvideo.net/?o=1&v=12&e=1765300000&t=abcDEF123';
const CJK = /[\u3400-\u9fff]/;
const ZH = '我们你他好的是在了不这那有会要说去来看想知道';

const ts = s => { const m = Math.floor(s / 60), sec = (s % 60).toFixed(3).padStart(6, '0'); return `00:${String(m).padStart(2, '0')}:${sec}`; };
const POS = ' position:50.00%,middle align:middle size:80.00% line:84.67%';

function cueBlock(i, t, text, style) {
  if (style === 'netflix') return `${i + 1}\n${ts(t)} --> ${ts(t + 2)}${POS}\n${text}`;
  return `${ts(t)} --> ${ts(t + 2)}\n${text}`;
}

// Build an indexed VTT: header with NOTE SegmentIndex, then segments of `perSeg` cues.
function buildVtt(texts, perSeg, style) {
  const segs = [];
  for (let s = 0; s * perSeg < texts.length; s++) {
    const chunk = texts.slice(s * perSeg, (s + 1) * perSeg);
    segs.push({ text: chunk.map((x, j) => cueBlock(s * perSeg + j, (s * perSeg + j) * 3, x, style)).join('\n\n') + '\n\n', count: chunk.length });
  }
  let header = '', prev = -1;
  while (prev !== Buffer.byteLength(header)) {
    prev = Buffer.byteLength(header);
    let off = prev;
    const rows = segs.map(sg => { const r = `NOTE Segment=${(sg.count * 3).toFixed(3)} ${Buffer.byteLength(sg.text)}@${off} ${sg.count}`; off += Buffer.byteLength(sg.text); return r; });
    header = 'WEBVTT\n\nNOTE Netflix subtitle\n\nNOTE SegmentIndex\n' + rows.join('\n') + '\nNOTE /SegmentIndex\n\n';
  }
  const full = header + segs.map(s => s.text).join('');
  let off = Buffer.byteLength(header);
  const rows = segs.map(sg => { const r = { offset: off, bytes: Buffer.byteLength(sg.text), count: sg.count }; off += r.bytes; return r; });
  return { full, buf: Buffer.from(full), header, rows };
}

function fakeZh(t) { let out = ''; const n = Math.max(2, Math.ceil(t.length / 2.4)); for (let i = 0; i < n; i++) out += ZH[(t.length + i) % ZH.length]; return out + '。'; }

function run(opts) {
  return new Promise((resolve, reject) => {
    const calls = { google: 0, source: 0 };
    const sandbox = {
      console: { log: m => (opts.logs || (opts.logs = [])).push(m) },
      setTimeout, clearTimeout,
      $argument: opts.argument === undefined ? 'Provider=Google&SourceLanguage=AUTO&Position=zh-first&Layout=bilingual' : opts.argument,
      $request: { url: opts.url || SUB_URL, method: 'GET', headers: { Range: `bytes=${opts.range[0]}-${opts.range[1]}`, 'User-Agent': 'Netflix/tvOS' } },
      $httpClient: {
        get(o, cb) {
          setImmediate(() => {
            if (o.url.startsWith('https://translate.googleapis.com/')) {
              calls.google++;
              if (opts.google) return opts.google(o, cb, calls);
              const q = decodeURIComponent(new URL(o.url).searchParams.get('q'));
              const rows = q.split('\r').map(fakeZh);
              return cb(null, { status: 200, headers: {} }, JSON.stringify([[[rows.join('\r'), q, null, null]]]));
            }
            calls.source++;
            assert.ok(o.headers['X-ZhEn-Probe'], 'source fetch must carry probe header');
            const m = /^bytes=(\d+)-(\d+)$/.exec(o.headers.Range);
            const buf = opts.server.buf, a = +m[1], z = Math.min(+m[2], buf.length - 1);
            cb(null, { status: 206, headers: { 'Content-Range': `bytes ${a}-${z}/${buf.length}`, 'Content-Length': String(z - a + 1) } }, buf.slice(a, z + 1).toString('utf8'));
          });
        },
      },
      $done(r) { resolve({ r, calls, logs: opts.logs || [] }); },
    };
    try { vm.runInNewContext(code, sandbox, { timeout: 2000 }); } catch (e) { reject(e); }
  });
}

function parseCues(body) {
  return body.split(/\n{2,}/).filter(b => b.includes('-->')).map(b => { const l = b.split('\n'); const ti = l.findIndex(x => x.includes('-->')); return { timing: l[ti], text: l.slice(ti + 1) }; });
}

const english = [
  "I can't believe you actually did that.", 'Where are you going?', "We need to talk about what happened last night.",
  'Okay.', "Don't worry, I've got this under control.", 'Who told you that?', "It's not what it looks like, I swear.",
  'Get in the car. Now!', "You're late again.", "I'll explain everything tomorrow morning.",
];
const texts = Array.from({ length: 40 }, (_, i) => english[i % english.length]);

const results = [];
async function test(name, fn) { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name + ' :: ' + e.message]); } }

(async () => {
  const nf = buildVtt(texts, 10, 'netflix');

  await test('Netflix-style segment -> bilingual, exact byte length, timings kept', async () => {
    const row = nf.rows[1];
    const { r } = await run({ server: nf, range: [row.offset, row.offset + row.bytes - 1] });
    const res = r.response; assert.ok(res, 'expected a synthesized response');
    assert.strictEqual(res.status, 206);
    assert.strictEqual(Buffer.byteLength(res.body), row.bytes);
    assert.strictEqual(res.headers['Content-Length'], String(row.bytes));
    assert.strictEqual(res.headers['Content-Range'], `bytes ${row.offset}-${row.offset + row.bytes - 1}/${nf.buf.length}`);
    assert.strictEqual(res.headers['X-ZhEn-Outcome'], 'BILINGUAL');
    const cues = parseCues(res.body), orig = parseCues(nf.buf.slice(row.offset, row.offset + row.bytes).toString());
    assert.strictEqual(cues.length, orig.length);
    cues.forEach((c, i) => {
      assert.strictEqual(c.timing.split(' ').slice(0, 3).join(' ').replace(/00:(\d\d:\d\d\.\d{3})/g, '$1'), orig[i].timing.split(' ').slice(0, 3).join(' ').replace(/00:(\d\d:\d\d\.\d{3})/g, '$1'));
      assert.ok(CJK.test(c.text[0]), 'first line Chinese');
      assert.strictEqual(c.text[1], orig[i].text[0].replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
    });
    results.push(['INFO', `  render mode ${res.headers['X-ZhEn-Render-Mode']}, payload ${res.headers['X-ZhEn-Payload-Bytes']}/${row.bytes} bytes`]);
  });

  await test('original-first position puts English on top', async () => {
    const row = nf.rows[0];
    const { r } = await run({ server: nf, range: [row.offset, row.offset + row.bytes - 1], argument: 'Provider=Google&SourceLanguage=AUTO&Position=original-first&Layout=bilingual' });
    const c = parseCues(r.response.body)[0];
    assert.ok(!CJK.test(c.text[0]) && CJK.test(c.text[1]));
  });

  await test('bare cues (no positioning to trim) -> never longer than original', async () => {
    const bare = buildVtt(texts, 10, 'bare');
    const row = bare.rows[0];
    const { r } = await run({ server: bare, range: [row.offset, row.offset + row.bytes - 1] });
    const res = r.response; assert.ok(res);
    assert.strictEqual(Buffer.byteLength(res.body), row.bytes);
    results.push(['INFO', `  bare cues outcome: ${res.headers['X-ZhEn-Outcome']}`]);
    if (res.headers['X-ZhEn-Outcome'] === 'CHINESE_ONLY') parseCues(res.body).forEach(c => assert.ok(c.text.length === 1 && CJK.test(c.text[0])));
  });

  await test('Layout=zh-only gives one Chinese line per cue', async () => {
    const row = nf.rows[2];
    const { r } = await run({ server: nf, range: [row.offset, row.offset + row.bytes - 1], argument: 'Layout=zh-only' });
    assert.strictEqual(r.response.headers['X-ZhEn-Outcome'], 'CHINESE_ONLY');
    parseCues(r.response.body).forEach(c => assert.ok(c.text.length === 1 && CJK.test(c.text[0])));
  });

  await test('header range is served unchanged', async () => {
    const { r } = await run({ server: nf, range: [0, nf.rows[0].offset - 1] });
    assert.strictEqual(r.response.body, nf.header);
    assert.strictEqual(r.response.headers['X-ZhEn-Outcome'], 'HEADER');
  });

  await test('video bytes (not WebVTT) pass through untouched', async () => {
    const video = { buf: Buffer.alloc(300000, 0x47) };
    const { r, calls } = await run({ server: video, range: [0, 4095] });
    assert.strictEqual(JSON.stringify(r), "{}"); assert.strictEqual(calls.google, 0);
  });

  await test('large range (> 48 KiB) passes through without any fetch', async () => {
    const { r, calls } = await run({ server: nf, range: [0, 60000] });
    assert.strictEqual(JSON.stringify(r), "{}"); assert.strictEqual(calls.source, 0);
  });

  await test('Google error -> original segment bytes returned', async () => {
    const row = nf.rows[3];
    const { r } = await run({ server: nf, range: [row.offset, row.offset + row.bytes - 1], google: (o, cb) => cb(null, { status: 503, headers: {} }, '') });
    assert.strictEqual(r.response.body, nf.buf.slice(row.offset, row.offset + row.bytes).toString());
    assert.strictEqual(r.response.headers['X-ZhEn-Outcome'], 'GOOGLE_REQUEST_FAILED');
  });

  await test('Google merging rows -> recovered by splitting batches', async () => {
    const row = nf.rows[1];
    const { r, calls } = await run({ server: nf, range: [row.offset, row.offset + row.bytes - 1], google: (o, cb) => {
      const q = decodeURIComponent(new URL(o.url).searchParams.get('q')).split('\r');
      const rows = q.map(fakeZh); const joined = q.length > 2 ? rows.slice(0, -2).join('\r') + rows.slice(-2).join('') : rows.join('\r');
      cb(null, { status: 200, headers: {} }, JSON.stringify([[[joined, '', null, null]]]));
    } });
    assert.strictEqual(r.response.headers['X-ZhEn-Outcome'], 'BILINGUAL');
    results.push(['INFO', `  recovered with ${calls.google} translate calls`]);
  });

  await test('Chinese subtitles selected -> left original', async () => {
    const zh = buildVtt(Array.from({ length: 10 }, () => '我不敢相信你真的这么做了。'), 10, 'netflix');
    const row = zh.rows[0];
    const { r, calls } = await run({ server: zh, range: [row.offset, row.offset + row.bytes - 1] });
    assert.strictEqual(r.response.body, zh.buf.slice(row.offset, row.offset + row.bytes).toString());
    assert.strictEqual(calls.google, 0);
  });

  await test('unexpanded {{{template}}} argument falls back to defaults', async () => {
    const row = nf.rows[0];
    const { r } = await run({ server: nf, range: [row.offset, row.offset + row.bytes - 1], argument: 'Provider=Google&SourceLanguage={{{SourceLanguage}}}' });
    assert.strictEqual(r.response.headers['X-ZhEn-Outcome'], 'BILINGUAL');
  });

  await test('missing $argument entirely still works', async () => {
    const row = nf.rows[0];
    const { r } = await run({ server: nf, range: [row.offset, row.offset + row.bytes - 1], argument: '' });
    assert.strictEqual(r.response.headers['X-ZhEn-Outcome'], 'BILINGUAL');
  });

  await test('special characters (& < >) are escaped and still fit', async () => {
    const sp = buildVtt(Array.from({ length: 10 }, (_, i) => i % 2 ? 'Tom & Jerry <3 forever!' : '[door slams] -> What?'), 10, 'netflix');
    const row = sp.rows[0];
    const { r } = await run({ server: sp, range: [row.offset, row.offset + row.bytes - 1] });
    assert.strictEqual(Buffer.byteLength(r.response.body), row.bytes);
    assert.ok(!/-->\s*What/.test(r.response.body.split('\n').filter(l => !/^\d/.test(l)).join('\n')), 'no injected timing arrow');
  });

  results.forEach(([s, n]) => console.log(s === 'INFO' ? n : `${s}  ${n}`));
  const failed = results.filter(r => r[0] === 'FAIL').length;
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
