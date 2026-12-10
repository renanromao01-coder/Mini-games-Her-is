import React, { useState } from 'react';
import { CHARACTER_MAP } from '../../data/characters';
import { DuelCard } from '../../data/duel';
import { cardArtUrl, hasCardArt } from '../../data/cardArt';
import { CharacterPortrait } from '../../components/CharacterPortrait';
import { HenchmanArt } from './DuelArt';

/**
 * Arte da carta do Duelo: imagem de desenho animado (public/art/<base>.webp).
 * Variações de tipo (id__pedra etc.) usam a imagem do personagem base.
 * Sem imagem (ou se ela falhar): retrato normal do personagem, ou arte vetorial do capanga.
 */
export const CardArt: React.FC<{ card: DuelCard }> = ({ card }) => {
  const [failedId, setFailedId] = useState<string | null>(null);
  const base = card.base || card.id;
  const char = card.side === 'henchman' ? null : CHARACTER_MAP[base];

  if (hasCardArt(base) && failedId !== base) {
    return (
      <img
        src={cardArtUrl(base)}
        alt={card.name}
        onError={() => setFailedId(base)}
        className="h-full w-full object-cover object-top"
        draggable={false}
      />
    );
  }
  return char ? (
    <CharacterPortrait char={char} className="h-full w-full !border-0 !rounded-none" />
  ) : (
    <HenchmanArt card={card} />
  );
};
