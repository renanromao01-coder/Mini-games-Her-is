// Cut-in estilo anime do especial: faixa diagonal na cor do personagem, rosto do desenho
// animado em destaque (public/art/face; sem ele, o retrato normal),
// nome do especial e onomatopeia. Toque para pular.
import React, { useEffect, useMemo, useState } from 'react';
import { DUEL_MAP } from '../data/duel';
import { audioEngine } from '../engine/audio';
import {
  CINEMATIC_FULL_MS,
  CINEMATIC_SHORT_MS,
  CinematicRequest,
  finishCinematic,
  subscribeCinematic,
} from '../engine/cinematic';
import { CharacterPortrait } from './CharacterPortrait';
import { faceArtUrl } from '../data/cardArt';
import { ComicBurst } from './ComicBurst';

export const UltCutInHost: React.FC<{ vibrate: boolean }> = ({ vibrate }) => {
  const [req, setReq] = useState<CinematicRequest | null>(null);

  useEffect(() => subscribeCinematic(setReq), []);

  useEffect(() => {
    if (!req) return;
    audioEngine.playStrikeCharge();
    window.setTimeout(() => audioEngine.playEncounterSting(), 120);
    if (vibrate) {
      try {
        navigator.vibrate?.(req.short ? 40 : [40, 60, 90]);
      } catch {
        // sem vibração
      }
    }
    const t = window.setTimeout(() => finishCinematic(req.id), req.short ? CINEMATIC_SHORT_MS : CINEMATIC_FULL_MS);
    return () => window.clearTimeout(t);
  }, [req, vibrate]);

  const word = useMemo(() => {
    const strikes = req ? DUEL_MAP[req.char.id]?.strikes : null;
    return strikes ? strikes[Math.floor(Math.random() * 3)].word : 'BOOM!';
  }, [req]);

  if (!req) return null;
  const { char, short } = req;
  const face = faceArtUrl(char.id);
  const ms = short ? CINEMATIC_SHORT_MS : CINEMATIC_FULL_MS;

  return (
    <div
      className={`cutin absolute inset-0 z-50 overflow-hidden ${short ? 'short' : ''} ${face ? 'has-face' : ''}`}
      style={{ ['--c1' as string]: char.colors.primary, ['--c2' as string]: char.colors.secondary, ['--c3' as string]: char.colors.accent, ['--ms' as string]: `${ms}ms` }}
      onPointerDown={() => finishCinematic(req.id)}
    >
      <div className="cutin-dim absolute inset-0" />
      <div className="cutin-stripe absolute left-[-20%] right-[-20%] top-1/2">
        <div className="cutin-lines absolute inset-0" />
        <div className={`cutin-portrait absolute ${face ? 'face' : ''}`}>
          {face ? (
            <CutInFace src={face} alt={char.name}>
              <CharacterPortrait char={char} className="h-full w-full !rounded-none !border-0" />
            </CutInFace>
          ) : (
            <CharacterPortrait char={char} className="h-full w-full !rounded-none !border-0" />
          )}
        </div>
        <div className="cutin-text absolute">
          <div className="duel-title text-[13px] leading-none text-white/90">{char.name.toUpperCase()}</div>
          <div className="duel-title text-[34px] leading-[0.95] text-white" style={{ textShadow: '3px 3px 0 #090d16' }}>
            {char.ultTitle}
          </div>
        </div>
      </div>
      {!short && (
        <div className="cutin-word-wrap absolute inset-x-0 top-[8%] h-[30%]">
          <ComicBurst word={word} color={char.colors.accent} shape="burst" x={0} y={0} rot={-10} scale={1.25} seed={req.id * 7919} />
        </div>
      )}
      <div className="cutin-flash absolute inset-0" />
    </div>
  );
};

/** Rosto do desenho animado; se a imagem falhar, mostra o retrato normal (children). */
const CutInFace: React.FC<{ src: string; alt: string; children: React.ReactNode }> = ({ src, alt, children }) => {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{children}</>;
  return <img src={src} alt={alt} onError={() => setFailed(true)} className="h-full w-full object-cover" draggable={false} />;
};
