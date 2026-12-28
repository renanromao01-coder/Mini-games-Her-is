/** Sons sintetizados na hora (sem arquivos) e vibração. Uma escolha só para os três jogos. */
let ctx: AudioContext | undefined;
let out: GainNode;
let noiseBuffer: AudioBuffer;

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const save = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* sem armazenamento, vale só nesta visita */ } };
export const load = read;

let muted = read('tinta.som') === 'nao';
export const isMuted = () => muted;
export function toggleMute(): boolean {
  muted = !muted;
  save('tinta.som', muted ? 'nao' : 'sim');
  return muted;
}

/** O navegador só libera som depois de um toque; chamar em qualquer toque é seguro. */
export function unlockAudio() {
  if (!ctx) {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    ctx = new Context();
    out = ctx.createGain();
    out.gain.value = 0.5;
    const limiter = ctx.createDynamicsCompressor();
    out.connect(limiter).connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function envelope(volume: number, attack: number, length: number, at: number) {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  g.connect(out);
  return g;
}

function tone(type: OscillatorType, from: number, to: number, length: number, volume: number, delay = 0) {
  if (!ctx || muted) return;
  const at = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length);
  o.connect(envelope(volume, 0.004, length, at));
  o.start(at);
  o.stop(at + length + 0.02);
}

function noise(freq: number, to: number, length: number, volume: number, q = 1, type: BiquadFilterType = 'bandpass', delay = 0) {
  if (!ctx || muted) return;
  const at = ctx.currentTime + delay;
  const n = ctx.createBufferSource();
  n.buffer = noiseBuffer;
  n.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, at);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + length);
  n.connect(f).connect(envelope(volume, 0.004, length, at));
  n.start(at, Math.random() * 0.5);
  n.stop(at + length + 0.02);
}

/** `power` vai de 0 a 1. */
export const SOUND = {
  click: () => tone('triangle', 520, 380, 0.07, 0.2),
  // Discos
  puck: (power: number) => {
    tone('triangle', 900 + power * 500, 260, 0.09, 0.25 + power * 0.35);
    noise(2600, 900, 0.05, 0.2 + power * 0.3);
  },
  rail: (power: number) => tone('triangle', 420, 190, 0.08, 0.08 + power * 0.18),
  cannon: () => { tone('sawtooth', 220, 45, 0.4, 0.5); noise(1800, 120, 0.35, 0.6, 0.6, 'lowpass'); },
  ability: () => { tone('sine', 380, 1150, 0.22, 0.25); tone('triangle', 760, 1500, 0.2, 0.12, 0.05); },
  shield: () => { tone('square', 240, 700, 0.18, 0.14); tone('sine', 900, 500, 0.3, 0.25); },
  /** Disco rápido cruzando a moldura. */
  whoosh: (power: number) => { noise(500 + power * 900, 3200, 0.1, 0.1 + power * 0.25, 1.4); noise(3000, 420, 0.24, 0.08 + power * 0.3, 1.1, 'bandpass', 0.08); },
  extra: () => { [523, 784, 1047].forEach((f, i) => tone('square', f, f * 1.01, 0.09, 0.12, i * 0.06)); noise(400, 4000, 0.3, 0.25); },
  illusion: () => { [0, 0.06, 0.12].forEach((t, i) => tone('sine', 900 + i * 260, 420 + i * 160, 0.3, 0.16, t)); noise(4200, 1400, 0.3, 0.12, 3); },
  poof: () => { tone('sine', 700, 160, 0.12, 0.16); noise(2800, 700, 0.12, 0.16); },
  stop: () => { tone('sawtooth', 700, 45, 0.45, 0.3); noise(5000, 200, 0.4, 0.35, 0.8, 'lowpass'); },
  boost: () => { tone('sawtooth', 110, 900, 0.32, 0.28); noise(600, 5200, 0.34, 0.4, 0.9); },
  tension: () => { tone('sine', 65, 42, 0.5, 0.7); },
  goal: () => [330, 415, 494, 659].forEach((f, i) => tone('sawtooth', f, f, 0.26, 0.17, i * 0.09)),
  // Vôlei
  bump: (power: number) => { tone('sine', 190, 105, 0.14, 0.5 + power * 0.2); noise(900, 300, 0.07, 0.3); },
  set: () => { tone('sine', 340, 220, 0.09, 0.3); noise(2400, 1500, 0.04, 0.12); },
  spike: (power: number) => {
    tone('sine', 260, 55, 0.2, 0.75);
    noise(3200, 500, 0.13, 0.5 + power * 0.4, 0.7);
  },
  block: () => { tone('square', 150, 70, 0.14, 0.4); noise(1300, 300, 0.12, 0.6); },
  /** Força cheia. */
  ready: () => { tone('triangle', 700, 1400, 0.09, 0.2); tone('sine', 1400, 1420, 0.16, 0.14, 0.07); },
  sand: () => noise(1500, 260, 0.3, 0.45, 0.5, 'lowpass'),
  net: () => noise(5200, 2500, 0.2, 0.2, 2),
  whistle: (long = false) => {
    for (const f of [2350, 2520]) tone('square', f, f * 1.02, long ? 0.75 : 0.28, 0.05);
    noise(2450, 2450, long ? 0.75 : 0.28, 0.12, 9);
  },
  perfect: (step = 0) => [0, 4, 7].forEach((n, i) => tone('triangle', 660 * 2 ** ((n + step * 3) / 12), 660 * 2 ** ((n + step * 3) / 12), 0.2, 0.16, i * 0.045)),
  crowd: (power: number) => { noise(700, 1100, 1.4, 0.12 + power * 0.2, 0.6); noise(1500, 900, 1.1, 0.06 + power * 0.1, 0.8, 'bandpass', 0.12); },
  // Não Deixa Cair: a batida sobe de tom conforme a bola esquenta.
  thock: (heat: number, perfect: boolean) => {
    tone('triangle', 320 + heat * 620, 130 + heat * 200, 0.1, 0.6);
    noise(1500 + heat * 2600, 500, 0.06, 0.35 + heat * 0.3);
    if (perfect) tone('sine', 1300 + heat * 900, 1500 + heat * 900, 0.16, 0.16, 0.01);
  },
  swish: () => noise(900, 2600, 0.1, 0.13, 1.2),
  hop: () => tone('sine', 260, 560, 0.1, 0.16),
  ghost: () => { tone('sine', 620, 240, 0.45, 0.2); tone('sine', 655, 250, 0.45, 0.16, 0.03); },
  ice: () => { [2100, 2700, 3300].forEach((f, i) => tone('triangle', f, f * 0.8, 0.16, 0.1, i * 0.04)); noise(6200, 3000, 0.2, 0.15, 2); },
  portal: () => { tone('sine', 480, 1700, 0.14, 0.2); tone('sine', 1500, 760, 0.16, 0.12, 0.08); },
  tick: (left: number) => tone('square', left < 1.5 ? 1250 : 880, left < 1.5 ? 1200 : 860, 0.045, 0.1),
  // Paintball
  shot: (volume = 1) => { noise(1700, 320, 0.09, 0.38 * volume, 0.9); tone('square', 210, 80, 0.06, 0.16 * volume); },
  splat: () => { noise(900, 180, 0.13, 0.32, 0.8, 'lowpass'); tone('sine', 260, 90, 0.09, 0.2); },
  hurt: () => { tone('sawtooth', 180, 60, 0.2, 0.35); noise(700, 200, 0.16, 0.45); },
  out: () => { tone('sawtooth', 330, 50, 0.55, 0.4); noise(1200, 100, 0.5, 0.5, 0.6, 'lowpass'); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, i === 3 ? 0.6 : 0.2, 0.28, i * 0.13)),
  lose: () => [392, 330, 262].forEach((f, i) => tone('triangle', f, f, i === 2 ? 0.6 : 0.24, 0.25, i * 0.19)),
};

/** Batida de fundo que acelera com a jogada; chamar a cada quadro com a intensidade (0 a 1) ou null para parar. */
let nextNote = 0;
let noteIndex = 0;
const BASS = [55, 55, 65.4, 55, 73.4, 55, 65.4, 82.4];
export function beat(intensity: number | null) {
  if (!ctx || muted || intensity === null) { nextNote = 0; return; }
  const now = ctx.currentTime;
  if (nextNote < now - 0.3 || nextNote === 0) nextNote = now + 0.05;
  while (nextNote < now + 0.12) {
    const at = nextNote - now;
    const i = noteIndex++;
    if (i % 4 === 0) tone('sine', 135, 42, 0.16, 0.42, at);
    if (i % 2 === 1 || intensity > 0.6) noise(7500, 6500, 0.035, 0.05 + intensity * 0.05, 1, 'highpass', at);
    if (i % 8 === 4) noise(1900, 1200, 0.1, 0.13, 0.8, 'bandpass', at);
    if (i % 2 === 0 || intensity > 0.45) {
      const f = BASS[(i >> 2) % BASS.length];
      tone('sawtooth', f * (i % 4 === 3 ? 2 : 1), f * (i % 4 === 3 ? 2 : 1), 0.11, 0.09 + intensity * 0.07, at);
    }
    if (intensity > 0.75 && i % 2 === 0) tone('square', BASS[(i >> 2) % 8] * 8, BASS[(i >> 2) % 8] * 8, 0.05, 0.035, at);
    // De 104 a 156 batidas por minuto, em semicolcheias.
    nextNote += 60 / (104 + intensity * 52) / 4;
  }
}

/** Zunido contínuo do disco: mais alto e agudo quanto mais rápido. */
let hum: { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } | null = null;
export function discHum(speed: number | null) {
  if (!ctx) return;
  if (!hum) {
    if (speed === null) return;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 5;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(out);
    source.start();
    hum = { source, filter, gain };
  }
  const k = Math.min(1, (speed ?? 0) / 400);
  hum.filter.frequency.setTargetAtTime(280 + k * 1900, ctx.currentTime, 0.04);
  hum.gain.gain.setTargetAtTime(speed === null || muted ? 0 : k * k * 0.5, ctx.currentTime, 0.04);
}

export function vibrate(ms: number | number[]) {
  if (!muted) try { navigator.vibrate?.(ms); } catch { /* sem vibração */ }
}
