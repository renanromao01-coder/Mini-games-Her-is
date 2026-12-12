// Passiva de cada personagem nos modos arcade.
// Os efeitos de ataque (dano, crítico, caos, cura ao derrotar) são aplicados em
// engine/abilities.ts; os de defesa, regeneração e carga do especial, pelos modos
// através de passiveHurt / passiveTick / passiveUltGain.
export interface Passive {
  title: string;
  desc: string;
  dmg?: number; // multiplicador fixo de dano
  fury?: number; // dano extra (até este valor) quanto menos vida tiver
  crit?: number; // chance de crítico (dano x2)
  chaos?: boolean; // dano aleatório de 0,5x a 2,5x
  healOnKill?: number; // vida recuperada ao derrotar um inimigo
  reduce?: number; // reduz o dano recebido (0,3 = -30%)
  dodge?: number; // chance de desviar de um golpe
  regen?: number; // vida por segundo
  ultGain?: number; // multiplicador de carga do especial
  ultPerSec?: number; // especial carregando sozinho (% por segundo)
  ultStart?: number; // especial já começa com essa carga (%)
}

export const PASSIVES: Record<string, Passive> = {
  ironman: { title: 'Mira do JARVIS', desc: '20% de chance de golpe crítico', crit: 0.2 },
  capamerica: { title: 'Escudo', desc: 'Recebe 30% menos dano', reduce: 0.3 },
  thor: { title: 'Digno', desc: '+15% de dano e o especial carrega mais rápido', dmg: 1.15, ultGain: 1.25 },
  hulk: { title: 'Fúria', desc: 'Quanto menos vida, mais forte (até +80%)', fury: 0.8 },
  spiderman: { title: 'Sentido Aranha', desc: '25% de chance de desviar de um golpe', dodge: 0.25 },
  wolverine: { title: 'Fator de Cura', desc: 'Recupera vida o tempo todo', regen: 2.5 },
  cyclops: { title: 'Visor de Rubi', desc: '+10% de dano e 15% de crítico', dmg: 1.1, crit: 0.15 },
  thanos: { title: 'Joias do Infinito', desc: 'Começa com o especial em 40%', ultStart: 40 },
  venom: { title: 'Simbionte', desc: 'Recupera vida ao derrotar inimigos', healOnKill: 4 },
  magneto: { title: 'Mestre do Magnetismo', desc: 'Especial carrega 40% mais rápido', ultGain: 1.4 },
  drdoom: { title: 'Armadura de Latvéria', desc: 'Recebe 20% menos dano e +10% de dano', reduce: 0.2, dmg: 1.1 },
  loki: { title: 'Ilusão', desc: '30% de chance de desviar de um golpe', dodge: 0.3 },
  greengoblin: { title: 'Bombas de Abóbora', desc: '20% de chance de crítico', crit: 0.2 },
  superman: { title: 'Homem de Aço', desc: 'Recebe 40% menos dano', reduce: 0.4 },
  batman: { title: 'Detetive', desc: '30% de chance de crítico', crit: 0.3 },
  wonderwoman: { title: 'Braceletes', desc: 'Recebe 25% menos dano e +10% de dano', reduce: 0.25, dmg: 1.1 },
  flash: { title: 'Força de Aceleração', desc: 'O especial carrega sozinho com o tempo', ultPerSec: 5 },
  greenlantern: { title: 'Força de Vontade', desc: 'Especial carrega 30% mais rápido e recupera vida', ultGain: 1.3, regen: 1 },
  aquaman: { title: 'Rei dos Mares', desc: '+10% de dano e recupera vida', dmg: 1.1, regen: 1.5 },
  robin: { title: 'Prodígio', desc: '15% de crítico e 10% de desvio', crit: 0.15, dodge: 0.1 },
  joker: { title: 'Caos', desc: 'Dano maluco: às vezes fraco, às vezes enorme', chaos: true },
  darkseid: { title: 'Efeito Ômega', desc: '+25% de dano', dmg: 1.25 },
  lexluthor: { title: 'Gênio', desc: 'Especial começa em 25% e carrega 20% mais rápido', ultStart: 25, ultGain: 1.2 },
  harleyquinn: { title: 'Sorte Maluca', desc: '35% de chance de crítico', crit: 0.35 },
  blackadam: { title: 'SHAZAM', desc: '+20% de dano e recebe 15% menos dano', dmg: 1.2, reduce: 0.15 },
  deathstroke: { title: 'Mercenário', desc: '+10% de dano e 25% de crítico', dmg: 1.1, crit: 0.25 },
};

export const NO_PASSIVE: Passive = { title: '', desc: '' };

export function getPassive(charId: string): Passive {
  return PASSIVES[charId] ?? NO_PASSIVE;
}

/** Dano recebido depois da passiva (desvio e redução). Devolve 0 se desviou. */
export function passiveHurt(p: Passive, amount: number): number {
  if (p.dodge && Math.random() < p.dodge) return 0;
  return Math.max(1, Math.round(amount * (1 - (p.reduce ?? 0))));
}

/** Multiplicador de carga do especial. */
export function passiveUltGain(p: Passive): number {
  return p.ultGain ?? 1;
}
