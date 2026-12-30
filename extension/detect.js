// Veil sensitive data detection. Pure text matching with no DOM access.
// Loaded as a content script before content.js, and as a module by the tests.
(() => {
  const SYM = '(?:[A-Z]{1,2}\\$|[$€£¥₹৳₽₩₺₫₱₪₦₴฿₡₲₵₸₭₮¢﷼]|(?<![A-Za-z])(?:Rs|Tk|RM)\\.?(?![A-Za-z]))';
  const CODE = '(?<![A-Za-z])(?:USD|EUR|GBP|BDT|INR|JPY|CNY|RMB|AUD|CAD|SGD|HKD|NZD|AED|SAR|QAR|KWD|CHF|SEK|NOK|DKK|PLN|CZK|HUF|PKR|LKR|NPR|MYR|IDR|THB|PHP|VND|KRW|TWD|ZAR|BRL|MXN|ARS|CLP|COP|RUB|UAH|TRY|EGP|NGN|KES|ILS)(?![A-Za-z])';
  const NUM = "\\d{1,2}(?:,\\d{2})+,\\d{3}(?:\\.\\d{1,2})?|\\d{1,3}(?:[,.\\u00a0\\u202f']\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?";
  const SUF = '(?:\\s?(?:[kKmMbB]n?|million|billion|thousand|lakh|crore)(?![A-Za-z]))?';
  const PRE = `[-−]?(?:${SYM}|${CODE})\\s?[-−]?(?:${NUM})${SUF}`;
  const POST = `[-−]?(?:${NUM})${SUF}\\s?(?:${SYM}|${CODE})`;
  const MONEY_RE = new RegExp(`${PRE}|${POST}`, 'gu');
  const FULL_RE = new RegExp(`^(?:${PRE}|${POST})$`, 'u');
  const PART_RE = new RegExp(`^(?:${SYM}|${CODE}|[-−]?(?:${NUM})${SUF})$`, 'u');
  const MONEY_WORDS = /(?<![A-Za-z])(?:total|sub-?total|grand total|price|prices|balance|amount|revenue|mrr|arr|salary|cost|costs|payment|payments|paid|due|fee|fees|income|profit|sales|earnings|budget|tax|refund|invoice|spent|spend|payout|net|gross|commission|discount)(?![A-Za-z])/i;
  const BARE_NUM_RE = /(?<![\d.,])(?:\d{1,2}(?:,\d{2})+,\d{3}(?:\.\d{1,2})?|\d{1,3}(?:[,.]\d{3})+(?:[.,]\d{1,2})?|\d+[.,]\d{2}|\d{3,})(?![\d.,]*\d)/g;
  const PURE_BARE_RE = /^(?:\d{1,2}(?:,\d{2})+,\d{3}(?:\.\d{1,2})?|\d{1,3}(?:[,.]\d{3})+(?:[.,]\d{1,2})?|\d+[.,]\d{2}|\d{3,})$/;

  function okPhone(s) {
    const d = s.replace(/\D/g, '');
    if (d.length < 9 || d.length > 15) return false;
    if (/^\d{4}-\d{1,2}-\d{1,2}/.test(s)) return false;          // a date
    if (/[+(]/.test(s)) return true;
    if (/^\d{1,3}(?:[ \u00a0]\d{3})+$/.test(s)) return false;     // 1 234 567 890
    if (/[ \u00a0-]/.test(s)) return true;
    return /^0\d{9,11}$/.test(s);                                  // 01712345678
  }

  function okCard(s) {
    const d = s.replace(/\D/g, '');
    if (d.length < 13 || d.length > 19) return false;
    let sum = 0;
    for (let i = 0; i < d.length; i++) {
      let n = +d[d.length - 1 - i];
      if (i % 2) { n *= 2; if (n > 9) n -= 9; }
      sum += n;
    }
    return sum % 10 === 0;
  }

  function okIban(s) {
    const v = s.replace(/ /g, '');
    const r = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55);
    let m = 0;
    for (const ch of r) m = (m * 10 + +ch) % 97;
    return m === 1;
  }

  // SHA-256 of a byte array. Synchronous, which crypto.subtle is not.
  const K = [];
  for (let n = 2; K.length < 64; n++) {
    let prime = true;
    for (let i = 2; i * i <= n; i++) if (n % i === 0) { prime = false; break; }
    if (prime) K.push(n);
  }
  const frac = (x) => ((x - Math.floor(x)) * 2 ** 32) >>> 0;
  const SHA_H = K.slice(0, 8).map((p) => frac(Math.sqrt(p)));
  const SHA_K = K.map((p) => frac(Math.cbrt(p)));
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  function sha256(bytes) {
    const msg = [...bytes, 0x80];
    while (msg.length % 64 !== 56) msg.push(0);
    const bits = bytes.length * 8;
    msg.push(0, 0, 0, 0, bits >>> 24, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);
    const h = SHA_H.slice();
    const w = new Array(64);
    for (let o = 0; o < msg.length; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = (msg[o + i * 4] << 24) | (msg[o + i * 4 + 1] << 16) | (msg[o + i * 4 + 2] << 8) | msg[o + i * 4 + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) | 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      [a, b, c, d, e, f, g, hh].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
    }
    return h.flatMap((v) => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
  }

  const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const B32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
  const B32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

  // Bitcoin: Base58Check for 1... and 3..., Bech32 or Bech32m for bc1...
  function okBitcoin(s) {
    if (s.startsWith('bc1')) {
      let c = 1;
      for (const v of [3, 3, 0, 2, 3, ...[...s.slice(3)].map((ch) => B32.indexOf(ch))]) {
        const top = c >>> 25;
        c = ((c & 0x1ffffff) << 5) ^ v;
        B32_GEN.forEach((g, i) => { if ((top >> i) & 1) c ^= g; });
      }
      return c === 1 || c === 0x2bc830a3;
    }
    let n = 0n;
    for (const ch of s) n = n * 58n + BigInt(B58.indexOf(ch));
    const hex = n.toString(16).padStart(50, '0');
    if (hex.length !== 50) return false;
    const b = hex.match(/../g).map((x) => parseInt(x, 16));
    const sum = sha256(sha256(b.slice(0, 21)));
    return b.slice(21).every((v, i) => v === sum[i]);
  }

  const OCT ='(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
  const V4 = `(?<![\\d.])(?:${OCT}\\.){3}${OCT}(?![\\d.]*\\d)`;
  // IPv6: all 8 groups, or fewer around one "::". Up to 8 groups in total.
  const H = '[\\da-fA-F]{1,4}';
  const V6 = `(?<![\\w:])(?:(?:${H}:){7}${H}|(?:${H}:){1,7}:|:(?::${H}){1,7}|${
    [1, 2, 3, 4, 5, 6].map((n) => `(?:${H}:){1,${n}}(?::${H}){1,${7 - n}}`).join('|')
  })(?:(?:\\.${OCT}){3}(?![\\d.]*\\d))?(?![\\w:])`;   // may end in a dotted IPv4
  const DETECTORS = {
    money: { hint: '\\d', re: MONEY_RE },
    email: { hint: '@', re: /[\w.%+-]+@[A-Za-z\d-]+(?:\.[A-Za-z\d-]+)*\.[A-Za-z]{2,}/g },
    phone: {
      hint: '\\d',
      re: /(?<![\w+]|\d[., \u00a0-])(?:\+\d{1,3}[ \u00a0-]?)?(?:\(\d{1,4}\)[ \u00a0-]?)?\d[\d \u00a0-]{6,16}\d(?![\w]|[., \u00a0-]\d)/g,
      ok: okPhone,
    },
    card: { hint: '\\d', re: /(?<![\d-])\d(?:[ -]?\d){12,18}(?![\d-])/g, ok: okCard },
    iban: { hint: '\\d', re: /\b[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){2,7}(?: ?[A-Z\d]{1,3})?\b/g, ok: okIban },
    key: {
      hint: '[_-]|AKIA|AIza|eyJ',
      re: /(?<![\w-])(?:(?:sk|pk|rk)_(?:live|test)_[A-Za-z\d]{10,}|gh[pousr]_[A-Za-z\d]{30,}|github_pat_\w{30,}|AKIA[\dA-Z]{16}|AIza[\w-]{35}|xox[abprs]-[A-Za-z\d-]{10,}|shp(?:at|ca|pa|ss)_[a-fA-F\d]{32}|sk-(?:proj-|ant-)?[\w-]{20,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,})(?![\w-])/g,
    },
    ip: {
      hint: '\\d\\.\\d|:[\\da-fA-F]{0,4}:',
      re: new RegExp(`${V4}|${V6}`, 'g'),
      ok: (s) => !s.includes(':') || /\d/.test(s),   // "a::b" is more often code than an address
    },
    crypto: {
      hint: '0x|bc1|[13][1-9A-HJ-NP-Za-km-z]{25}',
      re: /(?<!\w)(?:0x[\da-fA-F]{40}|[13][1-9A-HJ-NP-Za-km-z]{25,34}|bc1[02-9ac-hj-np-z]{11,71})(?!\w)/g,
      ok: (s) => s.startsWith('0x') || okBitcoin(s),
    },
    uuid: {
      hint: '[\\da-fA-F]{4}-',
      re: /(?<![\w-])[\da-fA-F]{8}(?:-[\da-fA-F]{4}){3}-[\da-fA-F]{12}(?![\w-])/g,
    },
  };

  // Custom entries: plain words, or /regex/ written between slashes.
  function buildCustomRE(list) {
    const parts = [];
    for (const raw of list) {
      const s = String(raw).trim();
      const m = s.match(/^\/(.+)\/[a-z]*$/);
      if (m) {
        try { new RegExp(m[1], 'u'); parts.push(`(?:${m[1]})`); } catch {}
      } else if (s) {
        parts.push(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      }
    }
    try { return parts.length ? new RegExp(parts.join('|'), 'giu') : null; } catch { return null; }
  }

  // Compiles a configuration ({ types, custom }) into a matcher.
  // find(text) returns sorted [start, end, type] spans that do not overlap.
  // The type is the detector's name, or 'custom'.
  function compile({ types = [], custom = [] } = {}) {
    const list = types.filter((t) => t in DETECTORS).map((t) => ({ ...DETECTORS[t], type: t }));
    const customRE = buildCustomRE(custom);
    const hints = list.map((d) => d.hint);
    if (customRE) hints.push('\\S');
    const hint = hints.length ? new RegExp(hints.join('|')) : null;

    function find(text) {
      const found = [];
      const add = (re, ok, type) => {
        for (const m of text.matchAll(re)) {
          if (m[0] && (!ok || ok(m[0]))) found.push([m.index, m.index + m[0].length, type]);
        }
      };
      for (const d of list) add(d.re, d.ok, d.type);
      if (customRE) add(customRE, null, 'custom');
      // Detectors can overlap (an amount inside a custom phrase), so merge.
      found.sort((a, b) => a[0] - b[0]);
      const spans = [];
      for (const [s, e, type] of found) {
        const last = spans[spans.length - 1];
        if (last && s < last[1]) last[1] = Math.max(last[1], e);
        else spans.push([s, e, type]);
      }
      return spans;
    }

    return { empty: !hint, test: (text) => !!hint && hint.test(text), find };
  }

  // ---------------------------------------------------------------------------
  // Placeholders for the Fake style: a made-up value with the outline of the
  // original. The text seeds the generator, so a value always gets the same
  // placeholder.
  // ---------------------------------------------------------------------------
  function seeded(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return () => {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), h | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (rnd, from) => from[Math.floor(rnd() * from.length)];
  const DIGITS = '0123456789';

  // New digits, with the first digit kept away from zero unless it was zero.
  function fakeNumber(s, rnd) {
    let first = true;
    return s.replace(/\d/g, (d) => {
      const lead = first;
      first = false;
      return lead ? (d === '0' ? d : pick(rnd, '123456789')) : pick(rnd, DIGITS);
    });
  }

  const LOWER = 'abcdefghijklmnopqrstuvwxyz';
  const UPPER = LOWER.toUpperCase();
  // New letters and digits. Case and every other character stay.
  const scramble = (s, rnd) => s.replace(/[A-Za-z\d]/g, (c) => pick(rnd, c < 'A' ? DIGITS : c < 'a' ? UPPER : LOWER));
  const fakeHex = (s, rnd) => {
    const from = /[A-F]/.test(s) ? '0123456789ABCDEF' : '0123456789abcdef';
    return s.replace(/[\da-fA-F]/g, () => pick(rnd, from));
  };
  // Keeps the start that the pattern matches and changes the rest.
  const keep = (re, rest) => (s, rnd) => {
    const n = s.match(re)?.[0].length || 0;
    return s.slice(0, n) + rest(s.slice(n), rnd);
  };

  const FIRST = ['alex', 'sam', 'maria', 'noah', 'lina', 'omar', 'emma', 'ravi', 'chloe', 'jonas', 'mei', 'lucas'];
  const LAST = ['morgan', 'rivera', 'chen', 'khan', 'novak', 'silva', 'baker', 'haddad', 'meyer', 'tanaka', 'costa', 'reid'];

  // Each octet keeps its number of digits and stays between 1 and 254.
  const fakeOctets = (s, rnd) => s.replace(/\d+/g, (o) => (
    o.length === 1 ? pick(rnd, '123456789') : String(o.length === 2 ? 10 + Math.floor(rnd() * 90) : 100 + Math.floor(rnd() * 155))
  ));

  const FAKERS = {
    money: fakeNumber,
    email: (s, rnd) => `${pick(rnd, FIRST)}.${pick(rnd, LAST)}@example.com`,
    phone: keep(/^(?:\+\d{1,3}|0)/, fakeNumber),
    card: keep(/^\d/, (s, rnd) => s.replace(/\d/g, () => pick(rnd, DIGITS))),
    iban: keep(/^[A-Z]{2}/, scramble),
    key: keep(/^(?:[a-z]+_(?:live|test)_|gh[pousr]_|github_pat_|AKIA|AIza|xox[abprs]-|shp[a-z]{2}_|sk-(?:proj-|ant-)?|eyJ)/, scramble),
    ip: (s, rnd) => {
      const i = s.includes('.') ? s.lastIndexOf(':') + 1 : s.length;   // where a dotted IPv4 part starts
      return fakeHex(s.slice(0, i), rnd) + fakeOctets(s.slice(i), rnd);
    },
    crypto: (s, rnd) => {
      if (s.startsWith('0x')) return '0x' + fakeHex(s.slice(2), rnd);
      if (s.startsWith('bc1')) return s.slice(0, 4) + s.slice(4).replace(/./g, () => pick(rnd, B32));
      return s[0] + s.slice(1).replace(/./g, (c) => pick(rnd, c < 'A' ? '123456789' : B58.slice(c < 'a' ? 9 : 33, c < 'a' ? 33 : 58)));
    },
    uuid: fakeHex,
  };

  function fake(type, text) {
    const rnd = seeded(text);
    const make = FAKERS[type] || scramble;
    let out = make(text, rnd);
    for (let i = 0; i < 5 && out === text; i++) out = make(text, rnd);
    return out;
  }

  const api = {
    TYPES: Object.keys(DETECTORS),
    compile,
    fake,
    money: { FULL_RE, PART_RE, WORDS: MONEY_WORDS, BARE_NUM_RE, PURE_BARE_RE },
  };
  if (typeof module === 'object') module.exports = api;
  else globalThis.VeilDetect = api;
})();
