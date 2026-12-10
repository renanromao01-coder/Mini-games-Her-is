import React, { useEffect, useState } from 'react';
import { CharacterDef } from '../data/characters';
import { cardArtUrl, hasCardArt } from '../data/cardArt';
import { fetchCharacterPortrait, getCachedPortrait } from '../engine/portraits';
import { getCharacterSpriteDataUrl } from '../engine/sprites';

interface CharacterPortraitProps {
  char: CharacterDef;
  className?: string;
  locked?: boolean;
}

/**
 * Retrato do personagem. Ordem: arte local (public/art, funciona offline) →
 * imagem da API (akabab/superhero-api) → sprite desenhado.
 */
export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({
  char,
  className = 'h-16 w-16',
  locked = false,
}) => {
  const [localFailedId, setLocalFailedId] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(() => getCachedPortrait(char.id));
  const [failed, setFailed] = useState(false);

  const useLocal = hasCardArt(char.id) && localFailedId !== char.id;

  useEffect(() => {
    setFailed(false);
    if (useLocal) return;
    const cached = getCachedPortrait(char.id);
    if (cached) {
      setUrl(cached);
      return;
    }
    let mounted = true;
    fetchCharacterPortrait(char).then((fetched) => {
      if (mounted && fetched) {
        setUrl(fetched);
      }
    });
    return () => {
      mounted = false;
    };
  }, [char, useLocal]);

  const spriteFallback = getCharacterSpriteDataUrl(char.id);
  const dim = locked ? 'brightness-35 grayscale' : '';

  return (
    <div
      className={`relative overflow-hidden rounded-lg border-3 border-[#090d16] ${className}`}
      style={{
        background: `linear-gradient(145deg, ${char.colors.primary}, ${char.colors.secondary})`,
      }}
    >
      {useLocal ? (
        <img
          src={cardArtUrl(char.id)}
          alt={char.name}
          onError={() => setLocalFailedId(char.id)}
          className={`h-full w-full object-cover object-top ${dim}`}
          draggable={false}
        />
      ) : url && !failed ? (
        <img
          src={url}
          alt={char.name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover object-top ${dim}`}
          draggable={false}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-slate-950/35 p-1">
          <img
            src={spriteFallback}
            alt={char.name}
            className={`pixel-render h-full w-full object-contain ${dim}`}
            draggable={false}
          />
        </div>
      )}
    </div>
  );
};
