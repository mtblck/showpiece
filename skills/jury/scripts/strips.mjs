// Motion as one picture: frames recorded over time, laid out as a labeled strip. Part of shoot.mjs.
import { pxDiff } from './arrive.mjs';

// Records frames for `ms` while `act` runs, as small JPEGs with their time from `t0`. Screenshots
// take what they take, so frames are as close as the machine allows, about 8 to 12 a second.
export async function frames(page, ms, t0, act = null) {
  const out = [];
  // With an action, the first frame is taken before it starts, so the strip begins on the old state.
  if (act) { const buf = await page.screenshot({ type: 'jpeg', quality: 60, scale: 'css' }).catch(() => null); if (buf) out.push({ t: Date.now() - t0, buf }); }
  const end = Date.now() + ms;
  const acting = act ? act() : null;
  while (Date.now() < end) {
    const t = Date.now() - t0;
    const buf = await page.screenshot({ type: 'jpeg', quality: 60, scale: 'css' }).catch(() => null);
    if (buf) out.push({ t, buf });
  }
  await acting;
  return out;
}

// One PNG of up to `n` frames, 4 across, each labeled with its time and how much of the screen
// changed since the previous kept frame. Frames are spread by how much changed, not by time, so a
// 0.9 s entrance inside a 4 s recording gets most of the cells; with nothing changing, by time.
// Drawn on a blank scratch page.
export async function strip(scratch, recorded, n = 12, cellW = 480) {
  const every = Math.max(1, Math.ceil(recorded.length / 60));
  const all = recorded.filter((_, i) => i % every === 0 || i === recorded.length - 1);
  const cum = [0];
  for (let i = 1; i < all.length; i++) cum.push(cum[i - 1] + await pxDiff(scratch, all[i - 1].buf, all[i].buf));
  const total = cum.at(-1);
  const k = Math.min(n, all.length);
  const idx = new Set([0, all.length - 1]);
  for (let j = 1; idx.size < k && j < k - 1; j++) {
    const target = total > 0.005 ? (total * j) / (k - 1) : null;
    idx.add(target === null ? Math.round((j * (all.length - 1)) / (k - 1)) : cum.findIndex((c) => c >= target));
  }
  for (let i = 1; idx.size < k && i < all.length; i++) idx.add(i);
  const picked = [...idx].sort((a, b) => a - b).map((i) => all[i]);
  const changes = [0];
  for (let i = 1; i < picked.length; i++) changes.push(await pxDiff(scratch, picked[i - 1].buf, picked[i].buf));
  const b64 = await scratch.evaluate(async ([frames, cellW]) => {
    const imgs = await Promise.all(frames.map(async (f) => { const i = new Image(); i.src = `data:image/jpeg;base64,${f.b64}`; await i.decode(); return i; }));
    const cellH = Math.round(cellW * imgs[0].height / imgs[0].width);
    const cols = 4, rows = Math.ceil(imgs.length / cols), label = 22, gap = 6;
    const c = new OffscreenCanvas(cols * (cellW + gap) + gap, rows * (cellH + label + gap) + gap);
    const x = c.getContext('2d');
    x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
    x.font = '14px monospace'; x.textBaseline = 'middle';
    imgs.forEach((img, i) => {
      const cx = gap + (i % cols) * (cellW + gap), cy = gap + Math.floor(i / cols) * (cellH + label + gap);
      x.fillStyle = '#eee';
      x.fillText(`${(frames[i].t / 1000).toFixed(2)} s   changed ${(frames[i].change * 100).toFixed(1)}%`, cx + 4, cy + label / 2);
      x.drawImage(img, cx, cy + label, cellW, cellH);
    });
    const blob = await c.convertToBlob({ type: 'image/png' });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }, [picked.map((f, i) => ({ t: f.t, b64: f.buf.toString('base64'), change: changes[i] })), cellW]);
  return { png: Buffer.from(b64, 'base64'), times: picked.map((f) => f.t), changes: changes.map((c) => Math.round(c * 1000) / 1000) };
}
