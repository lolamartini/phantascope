// Themes: rules that choose looks and colours from the music itself, so that one theme fits any song.
const LUMI_THEMES = (() => {
  const { min, max, abs } = Math, cl = v => v < 0 ? 0 : v > 1 ? 1 : v, MOODS = { calm: 'Quiet parts', mid: 'Steady parts', big: 'Big parts', hit: 'The moment it takes off' };
  // how full a moment sounds, from what the ear reports
  const full = f => 0.55 * f.level + 0.25 * f.bass + 0.2 * f.high;
  const hsl = (h, s, l) => { h = ((h % 1) + 1) % 1; const q = k => { const a = (k + h * 12) % 12; return Math.round(255 * (l - s * min(l, 1 - l) * max(-1, min(a - 3, 9 - a, 1)))).toString(16).padStart(2, '0'); }; return '#' + q(0) + q(8) + q(4); };
  // colours grown from the sound: dark sounds are blue and violet, bright ones pink and gold, and fuller music spreads them wider
  const grown = (pitch, e) => { const h = 0.6 + Math.round(cl(pitch) * 20) / 20 * 0.55, w = 0.1 + Math.round(e * 5) / 5 * 0.16; return [hsl(h - w * 0.5, 0.85, 0.3), hsl(h, 0.9, 0.58), hsl(h + w, 0.95, 0.65), hsl(h + w * 1.6, 1, 0.84)]; };
  // One step for each bar. The same rules run ahead of time for a finished song and live for a microphone.
  function director(theme) {
    const S = { mood: null, look: null, held: 0, hist: [], turn: {}, hit: 0 }, next = m => { const L = theme[m].length ? theme[m] : theme.mid.length ? theme.mid : theme.calm.length ? theme.calm : theme.big; if (!L.length) return null; S.turn[m] = (S.turn[m] ?? -1) + 1; return L[S.turn[m] % L.length]; };
    return (e, pitch) => {
      const was = S.hist.slice(-2), before = was.length ? was.reduce((a, b) => a + b, 0) / was.length : e; S.hist.push(e); if (S.hist.length > 4) S.hist.shift(); S.held++; if (S.hit > 0) S.hit--;
      const pad = 0.06, lo = 0.34 + (S.mood === 'calm' ? pad : -pad), hi = 0.68 + (S.mood === 'big' ? -pad : pad); let mood = e < lo ? 'calm' : e > hi ? 'big' : 'mid', change = null; const leap = S.mood && e - before > 0.3 && e > 0.6 && theme.hit.length;
      if (leap) { S.mood = mood; S.hit = 2; change = { look: next('hit'), kind: 'Cut', mood: 'hit' }; } else if (S.hit) return null; else if (mood !== S.mood && (S.held > 1 || !S.mood) || change === null && S.hitWas || S.held >= theme.every) { const up = mood === 'big' && S.mood && S.mood !== 'big'; S.mood = mood; change = { look: next(mood), kind: up ? 'Cut' : theme.change, mood }; } S.hitWas = S.hit === 1 || leap && S.hit; if (!change || !change.look) return null; S.held = 0;
      const pal = theme.pal === '@song' ? grown(pitch, e) : null; return { ...change, len: theme.len, pal, e };
    };
  }
  // the whole song at once: bars are weighed against each other, so quiet recordings and loud ones both get the full range
  function plan(theme, song) {
    const T = song.T, B = song.beats, m = song.meter || 4, bars = []; for (let i = song.down % m; i < B.length; i += m) bars.push(B[i]); if (!bars.length || bars[0] > 0.3) bars.unshift(0); else bars[0] = 0; const V = bars.map((a, i) => { const p = Math.floor(a * 60), q = max(p + 1, min(T.n, Math.floor((bars[i + 1] ?? song.dur) * 60))); let s = 0, h = 0, n = 0; for (let k = p; k < q && k < T.n; k++) { s += full({ level: T.level[k], bass: T.bass[k], high: T.high[k] }); h += T.pitch[k]; n++; } return [n ? s / n : 0, n ? h / n : 0]; }), at = k => { const s = V.map(v => v[k]).sort((a, b) => a - b); return [s[Math.floor(s.length * 0.08)], s[Math.floor((s.length - 1) * 0.94)]]; }, [lo, hi] = at(0), [pl, ph] = at(1), w = max(0.14, hi - lo), c = (lo + hi) / 2, pw = max(0.1, ph - pl), pc = (pl + ph) / 2, go = director(theme), out = [];
    bars.forEach((t, i) => { const r = go(cl(0.5 + (V[i][0] - c) / w), cl(0.5 + (V[i][1] - pc) / pw)); if (r) out.push({ t, ...r }); }); return out;
  }
  // live: the quietest and fullest it has heard lately stand in for the whole song
  function live(theme) {
    let go = director(theme), s = 0, h = 0, n = 0, bar = null, lo = null, hi = null, pl = 0, ph = 0; return (f, dt, forced) => { s += full(f) * dt; h += (f.pitch || 0) * dt; n += dt; const b = Math.floor((f.beatN - (f.bar4 ?? 0)) / 4 + 1e-6); if (b === bar || bar !== null && n < 0.6) return null; const first = bar === null; bar = b; const v = n ? s / n : 0, p = n ? h / n : 0; s = h = n = 0; if (first || lo === null) { if (!first) { lo = v; hi = v; pl = ph = p; } return go(forced ?? 0.5, 0.5); } lo = min(v, lo + (v - lo) * 0.03); hi = max(v, hi - (hi - v) * 0.03); pl = min(p, pl + (p - pl) * 0.03); ph = max(p, ph - (ph - p) * 0.03); const w = max(0.14, hi - lo), pw = max(0.1, ph - pl); return go(forced ?? cl(0.5 + (v - (lo + hi) / 2) / w), cl(0.5 + (p - (pl + ph) / 2) / pw)); };
  }
  const make = (id, name, looks, o = {}) => { const find = n => looks.filter(l => n.includes(l.name)).sort((a, b) => n.indexOf(a.name) - n.indexOf(b.name)).map(l => l.id); return { id, name, calm: find(o.calm || []), mid: find(o.mid || []), big: find(o.big || []), hit: find(o.hit || []), every: o.every || 8, change: o.change || 'Fade', len: o.len || 4, pal: o.pal ?? null }; };
  const starters = L => [
    make('t1', 'Tidepool', L, { calm: ['Northern sky', 'Jellyfish'], mid: ['Reef', 'Woven water'], big: ['Dusk bloom', 'Festival'], hit: ['Snow globe'], pal: 'Shallows' }), make('t2', 'From the song', L, { calm: ['Lava', 'Northern sky'], mid: ['Woven water', 'Rose window', 'Pen and light'], big: ['Petal engine', 'Roller disco'], hit: ['Festival'], pal: '@song' }),
    make('t3', 'Fireside', L, { calm: ['Candlelight'], mid: ['Campfire', 'Sand plate'], big: ['Lava', 'Petal engine'], hit: ['Festival'], pal: 'Ember', len: 8 }), make('t4', 'Warehouse', L, { calm: ['Interference'], mid: ['Warehouse', 'Roller disco'], big: ['Festival', 'Petal engine'], hit: ['Storm'], every: 4, change: 'From the middle', len: 2 })
  ];
  return { MOODS, full, grown, director, plan, live, starters, cl };
})();
if (typeof module !== 'undefined') module.exports = LUMI_THEMES;
