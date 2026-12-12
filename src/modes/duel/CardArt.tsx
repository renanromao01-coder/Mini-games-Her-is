import React, { useState } from 'react';
import { CHARACTER_MAP } from '../../data/characters';
import { DuelCard } from '../../data/duel';
import { cardArtUrl, hasCardArt } from '../../data/cardArt';
import { CharacterPortrait } from '../../components/CharacterPortrait';
import { HenchmanArt } from './DuelArt';

/**
 * Arte da carta do Duelo: imagem de desenho animado. Ordem: imagem própria da carta
 * (variações de tipo: public/art/<id>__<tipo>.webp) → imagem do personagem base
 * (public/art/<base>.webp) → retrato normal do personagem ou arte vetorial do capanga.
 */
export const CardArt: React.FC<{ card: DuelCard }> = ({ card }) => {
  const [failed, setFailed] = useState<string[]>([]);
  const base = card.base || card.id;
  const char = card.side === 'henchman' ? null : CHARACTER_MAP[base];
  const src = [card.id, base].find((id) => hasCardArt(id) && !failed.includes(id));

  if (src) {
    return (
      <img
        key={src}
        src={cardArtUrl(src)}
        alt={card.name}
        onError={() => setFailed((f) => [...f, src])}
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
