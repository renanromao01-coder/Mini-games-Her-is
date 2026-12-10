// Desenhos vetoriais do modo Duelo (sem emojis): ícones de pedra/papel/tesoura, estrelas,
// arte dos capangas e o balão de onomatopeia.
import React from 'react';
import { DuelCard, RpsType, RPS_COLOR } from '../../data/duel';

const INK = '#0b1020';

export const RpsIcon: React.FC<{ type: RpsType | null; size?: number }> = ({ type, size = 28 }) => {
  if (!type) {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
        <circle cx="20" cy="20" r="17" fill="#334155" stroke={INK} strokeWidth="3" />
        <text x="20" y="28" textAnchor="middle" fontSize="22" fontWeight="900" fill="#f8fafc" fontFamily="Bangers, Rubik, sans-serif">
          ?
        </text>
      </svg>
    );
  }
  if (type === 'pedra') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
        <path d="M6 27 L9 14 L18 7 L29 9 L35 19 L33 30 L21 34 L10 33 Z" fill="#a8a29e" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <path d="M11 15 L18 10 L26 11" fill="none" stroke="#e7e5e4" strokeWidth="3" strokeLinecap="round" />
        <path d="M20 19 L24 24 L22 29 M24 24 L29 23" fill="none" stroke="#57534e" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'papel') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
        <path d="M9 4 H25 L32 11 V36 H9 Z" fill="#f8fafc" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <path d="M25 4 V11 H32" fill="#cbd5e1" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <path d="M14 17 H27 M14 22 H27 M14 27 H23" stroke="#7dd3fc" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <path d="M17 22 L34 5" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <path d="M23 22 L6 5" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <path d="M17 22 L34 5" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M23 22 L6 5" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="12" cy="29" r="6" fill="none" stroke={INK} strokeWidth="6" />
      <circle cx="28" cy="29" r="6" fill="none" stroke={INK} strokeWidth="6" />
      <circle cx="12" cy="29" r="6" fill="none" stroke={RPS_COLOR.tesoura} strokeWidth="3" />
      <circle cx="28" cy="29" r="6" fill="none" stroke={RPS_COLOR.tesoura} strokeWidth="3" />
      <circle cx="20" cy="20" r="2.2" fill={INK} />
    </svg>
  );
};

export const StarsRow: React.FC<{ stars: number; buff?: number; size?: number }> = ({ stars, buff = 0, size = 14 }) => (
  <div className="flex items-center justify-center gap-[2px]">
    {Array.from({ length: Math.min(6, stars + buff) }).map((_, i) => {
      const extra = i >= stars;
      return (
        <svg key={i} width={size} height={size} viewBox="0 0 20 20" aria-hidden>
          <path
            d="M10 1.5 L12.6 7 L18.6 7.6 L14 11.6 L15.4 17.6 L10 14.5 L4.6 17.6 L6 11.6 L1.4 7.6 L7.4 7 Z"
            fill={extra ? '#4ade80' : '#facc15'}
            stroke={INK}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    })}
  </div>
);

/** Arte simples dos capangas (cada um com cores e "capacete" próprios). */
export const HenchmanArt: React.FC<{ card: DuelCard }> = ({ card }) => {
  const { primary, secondary, accent, skin } = card.colors;
  const id = card.id;
  return (
    <svg viewBox="0 0 100 120" className="h-full w-full" aria-hidden>
      <defs>
        <radialGradient id={`hg-${id}`} cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.55" />
          <stop offset="100%" stopColor={secondary} stopOpacity="0.9" />
        </radialGradient>
      </defs>
      <rect width="100" height="120" fill={`url(#hg-${id})`} />
      {/* ombros */}
      <path d="M12 120 Q14 82 50 78 Q86 82 88 120 Z" fill={primary} stroke={INK} strokeWidth="3" />
      <path d="M38 80 L50 96 L62 80" fill="none" stroke={accent} strokeWidth="3" />
      {/* cabeça */}
      {id === 'h_hiena' ? (
        <g stroke={INK} strokeWidth="3">
          <path d="M26 30 L34 12 L42 30 Z M58 30 L66 12 L74 30 Z" fill={secondary} />
          <ellipse cx="50" cy="50" rx="27" ry="24" fill={skin} />
          <ellipse cx="50" cy="64" rx="15" ry="10" fill={primary} />
          <circle cx="50" cy="58" r="4" fill={INK} />
          <path d="M40 68 Q50 76 60 68" fill="none" />
        </g>
      ) : id === 'h_simbionte' ? (
        <g stroke={INK} strokeWidth="3">
          <path d="M22 54 Q22 20 50 18 Q78 20 78 54 Q78 76 50 78 Q22 76 22 54 Z" fill={primary} />
          <path d="M28 44 Q38 36 46 50 Q36 54 28 44 Z M72 44 Q62 36 54 50 Q64 54 72 44 Z" fill="#f8fafc" />
          <path d="M34 64 Q50 74 66 64" fill="#f8fafc" />
        </g>
      ) : (
        <g stroke={INK} strokeWidth="3">
          <ellipse cx="50" cy="50" rx="24" ry="27" fill={skin} />
          {/* capacete / máscara */}
          {id === 'h_palhaco' ? (
            <>
              <path d="M24 40 Q26 14 50 16 Q74 14 76 40 Q64 30 50 32 Q36 30 24 40 Z" fill={secondary} />
              <circle cx="50" cy="56" r="6" fill="#ef4444" />
              <path d="M36 66 Q50 76 64 66" fill="none" stroke="#ef4444" strokeWidth="4" />
            </>
          ) : id === 'h_gigantegelo' ? (
            <path d="M26 36 Q30 18 50 18 Q70 18 74 36 L70 30 L64 36 L58 28 L50 36 L42 28 L36 36 L30 30 Z" fill={secondary} />
          ) : id === 'h_duendinho' ? (
            <path d="M24 42 Q24 16 50 16 Q76 16 76 42 L68 30 L50 26 L32 30 Z M30 22 L22 8 L38 18 M70 22 L78 8 L62 18" fill={secondary} />
          ) : (
            <path d="M24 46 Q24 18 50 18 Q76 18 76 46 L76 56 L24 56 Z" fill={primary} />
          )}
          {/* olhos */}
          <rect x="33" y="44" width="12" height="7" rx="2" fill={accent} />
          <rect x="55" y="44" width="12" height="7" rx="2" fill={accent} />
        </g>
      )}
    </svg>
  );
};

/** Balão de onomatopeia estilo quadrinho. */
export const Onomatopoeia: React.FC<{ word: string; color: string; x: number; y: number; rot: number }> = ({
  word,
  color,
  x,
  y,
  rot,
}) => {
  const pts: string[] = [];
  const n = 14;
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? 34 : 50;
    const a = (i * Math.PI) / n;
    pts.push(`${60 + Math.cos(a) * r * 1.15},${50 + Math.sin(a) * r * 0.8}`);
  }
  const fontSize = word.length > 9 ? 17 : word.length > 6 ? 21 : 26;
  return (
    <div className="onoma-pop pointer-events-none absolute z-30" style={{ left: x, top: y, ['--rot' as string]: `${rot}deg` }}>
      <svg width="170" height="130" viewBox="0 0 120 100" style={{ marginLeft: -85, marginTop: -65 }}>
        <polygon points={pts.join(' ')} fill="#fde047" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        <polygon points={pts.join(' ')} fill="none" stroke="#ffffff" strokeWidth="1.5" transform="translate(60 50) scale(0.82) translate(-60 -50)" />
        <text
          x="60"
          y="50"
          dy="0.36em"
          textAnchor="middle"
          fontSize={fontSize}
          fontFamily="Bangers, 'Press Start 2P', sans-serif"
          fill={color}
          stroke={INK}
          strokeWidth="2.5"
          paintOrder="stroke"
          letterSpacing="1"
        >
          {word}
        </text>
      </svg>
    </div>
  );
};
