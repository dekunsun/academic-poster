// Units after numbers in normalized (lower-case) text, so that 408 min is recognised as 6.8 h and 2.6 min is
// not taken for 2.6 h. Only plain metric and time units; anything else is "no unit known", which never raises a
// finding. Lower-casing makes "mpa" and "mw" ambiguous: they are read as megapascal and milliwatt.
const T = {
  time: { ps: 1e-12, ns: 1e-9, "μs": 1e-6, us: 1e-6, microseconds: 1e-6, ms: 1e-3, milliseconds: 1e-3, s: 1, sec: 1, seconds: 1, "秒": 1, min: 60, mins: 60, minutes: 60, minute: 60, "分钟": 60, h: 3600, hr: 3600, hours: 3600, hour: 3600, "小时": 3600, days: 86400, day: 86400, d: 86400, "天": 86400, weeks: 604800, week: 604800, "周": 604800 },
  length: { pm: 1e-12, nm: 1e-9, "μm": 1e-6, um: 1e-6, mm: 1e-3, cm: 1e-2, m: 1, metres: 1, meters: 1, km: 1e3 },
  pressure: { pa: 1, kpa: 1e3, mpa: 1e6, gpa: 1e9 },
  voltage: { nv: 1e-9, "μv": 1e-6, uv: 1e-6, mv: 1e-3, v: 1, kv: 1e3 },
  power: { pw: 1e-12, nw: 1e-9, "μw": 1e-6, mw: 1e-3, w: 1, kw: 1e3 },
  frequency: { hz: 1, khz: 1e3, mhz: 1e6, ghz: 1e9 },
  mass: { ng: 1e-9, "μg": 1e-6, mg: 1e-3, g: 1, kg: 1e3 },
  volume: { "μl": 1e-6, ul: 1e-6, ml: 1e-3, l: 1 },
  field: { pt: 1e-12, nt: 1e-9, "μt": 1e-6, mt: 1e-3 },
  temperature: { mk: 1e-3, k: 1 },
};
const LOOKUP = new Map();
for (const [dim, units] of Object.entries(T)) for (const [u, f] of Object.entries(units)) LOOKUP.set(u, { dim, factor: f, unit: u });
const NAMES = [...LOOKUP.keys()].sort((a, b) => b.length - a.length).join("|");
const NUM = "[+-]?\\d+(?:\\.\\d+)?";
// The unit may follow directly, or after the other end of a range or list: "88 to 142 ms", "5.1, 5.9 and 6.2 h".
const AFTER = new RegExp(`^\\s*(?:(?:-|to|and|,|或|和|至|到|~|±)\\s*${NUM}\\s*){0,3}(${NAMES})(?![a-z0-9μ])((?:\\s*[/·]\\s*[a-zμ]+\\^?-?\\d*|\\s+[a-zμ]+\\^?-\\d)*)`);

/** @returns {{dim, factor, unit, rest}|null} rest is what makes it a compound unit ("/min"), "" for a plain one */
export function unitAfter(after) {
  const m = AFTER.exec(after);
  if (!m) return null;
  return { ...LOOKUP.get(m[1]), rest: m[2].replace(/\s+/g, "") };
}
export const sameQuantity = (a, b) => a.dim === b.dim && a.rest === b.rest && Math.abs(a.base - b.base) <= 1e-9 * Math.max(Math.abs(a.base), Math.abs(b.base));
export const toNumber = (n) => Number(n.mant) * 10 ** n.exp;
