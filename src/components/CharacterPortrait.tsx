import React, { useEffect, useState } from 'react';
import { CharacterDef } from '../data/characters';
import { fetchCharacterPortrait, getCachedPortrait } from '../engine/portraits';
import { getCharacterSpriteDataUrl } from '../engine/sprites';

interface CharacterPortraitProps {
  char: CharacterDef;
  className?: string;
  locked?: boolean;
}

export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({
  char,
  className = 'h-16 w-16',
  locked = false,
}) => {
  const [url, setUrl] = useState<string | null>(() => getCachedPortrait(char.id));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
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
  }, [char]);

  const spriteFallback = getCharacterSpriteDataUrl(char.id);

  return (
    <div
      className={`relative overflow-hidden rounded-lg border-3 border-[#090d16] ${className}`}
      style={{
        background: `linear-gradient(145deg, ${char.colors.primary}, ${char.colors.secondary})`,
      }}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={char.name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover object-top ${
            locked ? 'brightness-35 grayscale' : ''
          }`}
          draggable={false}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-slate-950/35 p-1">
          <img
            src={spriteFallback}
            alt={char.name}
            className={`pixel-render h-full w-full object-contain ${
              locked ? 'brightness-35 grayscale' : ''
            }`}
            draggable={false}
          />
        </div>
      )}
    </div>
  );
};
