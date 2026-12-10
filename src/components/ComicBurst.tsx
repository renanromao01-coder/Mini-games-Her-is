// Onomatopeia de quadrinho: balão (explosão, nuvem, raio ou rachado) com retícula de pontinhos,
// raios de impacto em volta e letras 3D que entram quicando uma a uma.
import React, { useMemo } from 'react';

export type BurstShape = 'burst' | 'cloud' | 'bolt' | 'crack';

const INK = '#0b1020';

// Fundo do balão: cores claras para a palavra aparecer bem.
const FILLS = ['#fde047', '#ffffff', '#fb923c', '#67e8f9', '#f9a8d4', '#bef264'];

/** Gerador pseudoaleatório com semente (o balão não muda a cada renderização). */
function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function shapePath(shape: BurstShape, rand: () => number): string {
  const cx = 100;
  const cy = 70;
  const pts: string[] = [];
  if (shape === 'cloud') {
    // nuvem: bolotas em volta
    const n = 11;
    let d = '';
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * 78;
      const y0 = cy + Math.sin(a0) * 50;
      const x1 = cx + Math.cos(a1) * 78;
      const y1 = cy + Math.sin(a1) * 50;
      const am = (a0 + a1) / 2;
      const bulge = 1.32 + rand() * 0.12;
      const qx = cx + Math.cos(am) * 78 * bulge;
      const qy = cy + Math.sin(am) * 50 * bulge;
      d += `${i === 0 ? `M${x0.toFixed(1)},${y0.toFixed(1)}` : ''} Q${qx.toFixed(1)},${qy.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
    }
    return `${d} Z`;
  }
  if (shape === 'bolt') {
    // balão em zigue-zague elétrico, mais largo
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = i % 2 ? 0.78 : 1 + rand() * 0.18;
      pts.push(`${(cx + Math.cos(a) * 88 * r).toFixed(1)},${(cy + Math.sin(a) * 52 * r).toFixed(1)}`);
    }
    return `M${pts.join(' L')} Z`;
  }
  // explosão estrelada (burst) ou rachada (crack: pontas irregulares e compridas)
  const n = shape === 'crack' ? 11 : 15;
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 + (shape === 'crack' ? (rand() - 0.5) * 0.25 : 0);
    const outer = shape === 'crack' ? 0.95 + rand() * 0.45 : 1 + rand() * 0.16;
    const r = i % 2 ? 0.66 + rand() * 0.06 : outer;
    pts.push(`${(cx + Math.cos(a) * 84 * r).toFixed(1)},${(cy + Math.sin(a) * 56 * r).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z`;
}

/** Cinza/sem cor fica apagado no balão: troca por vermelho-quadrinho. */
function isGray(hex: string) {
  const h = hex.replace('#', '');
  if (h.length < 6) return false;
  const v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return Math.max(...v) - Math.min(...v) < 40;
}

function luminance(hex: string) {
  const h = hex.replace('#', '');
  if (h.length < 6) return 0.5;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

interface ComicBurstProps {
  word: string;
  color: string; // cor do golpe
  shape?: BurstShape;
  x: number;
  y: number;
  rot?: number;
  scale?: number;
  seed?: number;
}

export const ComicBurst: React.FC<ComicBurstProps> = ({ word, color, shape = 'burst', x, y, rot = 0, scale = 1, seed }) => {
  const look = useMemo(() => {
    const rand = rng(seed ?? Math.floor(Math.random() * 1e9));
    const path = shapePath(shape, rand);
    // fundo: evita a mesma cor da palavra
    const fills = FILLS.filter((f) => Math.abs(luminance(f) - luminance(color)) > 0.25 || luminance(color) < 0.35);
    const fill = fills[Math.floor(rand() * fills.length)] || '#fde047';
    const rays = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2 + rand() * 0.2;
      return { a, len: 18 + rand() * 22 };
    });
    return { path, fill, rays };
  }, [shape, color, seed]);

  // Palavra: cor do golpe com brilho; se a cor for escura demais, usa vermelho-quadrinho.
  const lum = luminance(color);
  const textColor = lum < 0.18 || isGray(color) ? '#ef4444' : lum > 0.62 ? '#f97316' : color;
  const letters = Array.from(word);
  const fontSize = (letters.length > 10 ? 22 : letters.length > 6 ? 28 : 38) * scale;
  const id = useMemo(() => `cb${Math.floor(Math.random() * 1e9)}`, []);

  return (
    <div
      className="comic-burst pointer-events-none absolute z-30"
      style={{ left: x, top: y, ['--rot' as string]: `${rot}deg`, width: 230 * scale, height: 160 * scale, marginLeft: -115 * scale, marginTop: -80 * scale }}
    >
      <svg viewBox="-30 -30 260 200" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <pattern id={`${id}-dots`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(20)">
            <circle cx="3.5" cy="3.5" r="1.6" fill={INK} opacity="0.18" />
          </pattern>
          <clipPath id={`${id}-clip`}>
            <path d={look.path} />
          </clipPath>
        </defs>
        {/* raios de impacto */}
        <g className="comic-rays" stroke={INK} strokeWidth="4" strokeLinecap="round">
          {look.rays.map((r, i) => {
            const x1 = 100 + Math.cos(r.a) * 96;
            const y1 = 70 + Math.sin(r.a) * 66;
            const x2 = 100 + Math.cos(r.a) * (96 + r.len);
            const y2 = 70 + Math.sin(r.a) * (66 + r.len * 0.7);
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>
        {/* sombra + balão + retícula + brilho */}
        <path d={look.path} fill={INK} transform="translate(6 7)" />
        <path d={look.path} fill={look.fill} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
        <rect x="-40" y="-40" width="280" height="220" fill={`url(#${id}-dots)`} clipPath={`url(#${id}-clip)`} />
        <path d={look.path} fill="none" stroke="#ffffff" strokeWidth="3" opacity="0.7" transform="translate(100 70) scale(0.86) translate(-100 -70)" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="comic-word" style={{ fontSize, ['--wc' as string]: textColor }}>
          {letters.map((ch, i) => (
            <span key={i} className="comic-letter" style={{ animationDelay: `${60 + i * 35}ms`, ['--tilt' as string]: `${(i % 2 ? 1 : -1) * (3 + (i % 3) * 2)}deg` }}>
              {ch === ' ' ? ' ' : ch}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
};

/** Balão que combina com cada tipo de golpe. */
export function burstShapeFor(kind: string): BurstShape {
  switch (kind) {
    case 'beam':
    case 'bolt':
      return 'bolt';
    case 'breath':
      return 'cloud';
    case 'slash':
    case 'quake':
      return 'crack';
    default:
      return Math.random() < 0.3 ? 'crack' : 'burst';
  }
}
