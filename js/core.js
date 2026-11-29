/* =========================================================
 * 共用工具：雜湊、兌換碼、格式化、積木繪圖
 * （資料存取一律走 js/api.js，不在這裡）
 * ========================================================= */
window.MLB = window.MLB || {};

(function (MLB) {
  const cfg = MLB.config;
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 去除 I O 0 1 避免混淆

  /* ---------------- 雜湊 / 兌換碼 ---------------- */
  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function randomId(len = 6) {
    const bytes = crypto.getRandomValues(new Uint8Array(len));
    return [...bytes].map(b => ALPHABET[b % 32]).join('');
  }

  async function signId(id) {
    const hex = await sha256Hex(`${cfg.signSecret}|${id}`);
    let out = '';
    for (let i = 0; i < 4; i++) out += ALPHABET[parseInt(hex.substr(i * 2, 2), 16) % 32];
    return out;
  }

  /** 把掃描或手動輸入的內容整理成 ABCDEF-1234 格式；格式不對回傳 null */
  function parseCode(raw) {
    let s = String(raw || '').trim().toUpperCase();
    if (s.startsWith(cfg.qrPrefix.toUpperCase())) s = s.slice(cfg.qrPrefix.length);
    s = s.replace(/[^A-Z0-9]/g, '');
    return s.length === 10 ? `${s.slice(0, 6)}-${s.slice(6)}` : null;
  }

  /* ---------------- 聯絡方式 ---------------- */
  function normalizeContact(c) {
    c = String(c || '').trim();
    if (c.includes('@')) return c.toLowerCase();
    return c.replace(/[^\d]/g, '');
  }

  function isValidContact(c) {
    if (c.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c);
    return /^09\d{8}$/.test(c);
  }

  /* ---------------- 等角積木繪圖（SVG） ---------------- */
  function shade(hex, amt) {
    let h = hex.slice(1);
    if (h.length === 3) h = [...h].map(ch => ch + ch).join('');
    const n = parseInt(h, 16);
    const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = v => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
    return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  /** cubes: [{x,y,z,c}] → SVG 字串。opts: { size, stud, stroke, strokeWidth, pad } */
  function isoSVG(cubes, opts = {}) {
    const s = opts.size || 24, w = s * 0.866, h = s * 0.5;
    const stroke = opts.stroke || '#1F2340';
    const P = (x, y, z) => [(x - y) * w, (x + y) * h - z * s];
    const sorted = [...cubes].sort((a, b) => (a.x + a.y + a.z) - (b.x + b.y + b.z) || a.z - b.z);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const track = pts => pts.forEach(([x, y]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); });
    const poly = (pts, fill) => { track(pts); return `<polygon points="${pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="${fill}"/>`; };
    let body = '';
    for (const { x, y, z, c } of sorted) {
      const top = [P(x, y, z + 1), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)];
      const right = [P(x + 1, y, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1)];
      const left = [P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)];
      body += `<g>${poly(top, shade(c, 0.28))}${poly(left, c)}${poly(right, shade(c, -0.25))}`;
      if (opts.stud !== false && !cubes.some(o => o.x === x && o.y === y && o.z === z + 1)) {
        const [cx, cy] = P(x + 0.5, y + 0.5, z + 1);
        const rx = w * 0.36, ry = h * 0.36, d = s * 0.14;
        body += `<path d="M${cx - rx},${cy} v${-d} a${rx},${ry} 0 0 0 ${rx * 2},0 v${d} a${rx},${ry} 0 0 1 ${-rx * 2},0z" fill="${shade(c, -0.12)}"/>`;
        body += `<ellipse cx="${cx}" cy="${cy - d}" rx="${rx}" ry="${ry}" fill="${shade(c, 0.45)}"/>`;
      }
      body += '</g>';
    }
    const pad = opts.pad ?? 4;
    const vb = [minX - pad, minY - pad - s * 0.2, maxX - minX + pad * 2, maxY - minY + pad * 2 + s * 0.2];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(v => v.toFixed(1)).join(' ')}" stroke="${stroke}" stroke-width="${opts.strokeWidth ?? 1.4}" stroke-linejoin="round" role="img" aria-hidden="true">${body}</svg>`;
  }

  /** 由「柱子」描述產生積木：[{x,y,h,c}]，c 可為顏色陣列（由下往上） */
  function towers(list) {
    const cubes = [];
    for (const t of list) for (let z = 0; z < t.h; z++) cubes.push({ x: t.x, y: t.y, z, c: Array.isArray(t.c) ? t.c[z % t.c.length] : t.c });
    return cubes;
  }

  /* ---------------- 其他小工具 ---------------- */
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function fmtTime(ts) {
    const d = new Date(ts);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  const lang = id => MLB.languages.find(l => l.id === id);
  const task = id => MLB.tasks.find(t => t.id === Number(id));
  const points = p => (p ? Object.keys(p.done || {}).length : 0);

  Object.assign(MLB, {
    sha256Hex, randomId, signId, parseCode, normalizeContact, isValidContact,
    isoSVG, towers, shade, esc, fmtTime, lang, task, points,
  });
})(window.MLB);
