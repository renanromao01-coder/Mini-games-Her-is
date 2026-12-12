// Modo Duelo: cartas de pedra, papel e tesoura.
// Tipos diferentes: vale o pedra-papel-tesoura. Tipos iguais: vence quem tem mais estrelas;
// empate de estrelas: o mais rápido (raios na carta). Encontros temáticos podem mudar a regra.
import { CHARACTER_MAP, CharacterColors, Universe } from './characters';

export type RpsType = 'pedra' | 'papel' | 'tesoura';

export const RPS_BEATS: Record<RpsType, RpsType> = {
  pedra: 'tesoura',
  tesoura: 'papel',
  papel: 'pedra',
};

export const RPS_LABEL: Record<RpsType, string> = {
  pedra: 'PEDRA',
  papel: 'PAPEL',
  tesoura: 'TESOURA',
};

export const RPS_VERB: Record<RpsType, string> = {
  pedra: 'quebra',
  tesoura: 'corta',
  papel: 'embrulha',
};

export const RPS_COLOR: Record<RpsType, string> = {
  pedra: '#f59e0b',
  papel: '#38bdf8',
  tesoura: '#f43f5e',
};

/** Movimentos básicos de golpe; o desenho de cada um fica em engine/strikeFx.ts. */
export type StrikeKind =
  | 'punch' // punho (ou mandíbula, marreta...) voa até a outra carta
  | 'beam' // feixe contínuo
  | 'bolt' // relâmpago em zigue-zague
  | 'breath' // cone de partículas (gelo, vento, água, fumaça)
  | 'projectile' // objeto girando
  | 'slash' // riscos de corte
  | 'sky' // algo cai do céu em cima da carta
  | 'quake' // rachadura no chão até a carta
  | 'snap'; // flash branco e a carta vira poeira

export type StrikeShape =
  | 'fist'
  | 'jaws'
  | 'mallet'
  | 'boxglove'
  | 'missile'
  | 'shield'
  | 'hammer'
  | 'web'
  | 'batarang'
  | 'bomb'
  | 'dagger'
  | 'bat'
  | 'orb'
  | 'metal'
  | 'tentacle'
  | 'lasso'
  | 'trident'
  | 'shark'
  | 'staff'
  | 'card'
  | 'star'
  | 'bolt'
  | 'snowball';

/** Como a carta perdedora reage ao golpe. */
export type HitFx = 'knock' | 'burn' | 'shock' | 'freeze' | 'dust' | 'wet' | 'cut' | 'crush' | 'stuck';

export interface Strike {
  name: string;
  kind: StrikeKind;
  color: string;
  word: string; // onomatopeia
  shape?: StrikeShape;
  count?: number; // vários projéteis / socos
  wide?: boolean; // feixe largo
  double?: boolean; // dois feixes (visão de calor)
  fx?: HitFx;
}

export type DuelSide = 'hero' | 'villain' | 'henchman';

export interface DuelCard {
  id: string;
  base: string; // id do personagem (as variações de tipo compartilham)
  name: string;
  variant?: string; // título da variação de tipo (ex.: "Colosso")
  universe: Universe;
  side: DuelSide;
  rps: RpsType;
  stars: number; // 1 a 5
  speed: number;
  vel: number; // velocidade mostrada na carta (1 a 5 raios); desempata quando tipo e estrelas são iguais
  colors: CharacterColors;
  boss?: string; // capanga: id do vilão chefe
  strikes: [Strike, Strike, Strike];
}

const S = (
  name: string,
  kind: StrikeKind,
  color: string,
  word: string,
  extra: Partial<Strike> = {},
): Strike => ({ name, kind, color, word, ...extra });

interface CharDuelData {
  rps: RpsType;
  stars: number;
  strikes: [Strike, Strike, Strike];
}

// Pedra = força bruta · Tesoura = lâminas e tecnologia · Papel = magia e energia
const CHAR_DUEL: Record<string, CharDuelData> = {
  // ---------- Marvel heróis ----------
  ironman: {
    rps: 'tesoura',
    stars: 4,
    strikes: [
      S('Raio Repulsor', 'beam', '#bff6ff', 'ZZZAP!'),
      S('Mini-Mísseis', 'projectile', '#f97316', 'KA-BOOM!', { shape: 'missile', count: 3, fx: 'burn' }),
      S('Unibeam', 'beam', '#38f2ff', 'VRRRMM!', { wide: true }),
    ],
  },
  capamerica: {
    rps: 'pedra',
    stars: 3,
    strikes: [
      S('Escudo Arremessado', 'projectile', '#dc2626', 'THWACK!', { shape: 'shield' }),
      S('Soco de Investida', 'punch', '#1d4ed8', 'POW!'),
      S('Empurrão de Escudo', 'breath', '#e2e8f0', 'BLAM!'),
    ],
  },
  thor: {
    rps: 'papel',
    stars: 5,
    strikes: [
      S('Mjolnir', 'projectile', '#cbd5e1', 'WHAM!', { shape: 'hammer' }),
      S('Raio do Céu', 'sky', '#7dd3fc', 'KRA-KOOM!', { shape: 'bolt', fx: 'shock' }),
      S('Relâmpago', 'bolt', '#93c5fd', 'ZZZAP!', { fx: 'shock' }),
    ],
  },
  hulk: {
    rps: 'pedra',
    stars: 5,
    strikes: [
      S('Punho Gigante', 'punch', '#22c55e', 'SMASH!'),
      S('Pisão Sísmico', 'quake', '#a16207', 'KRAKA-BOOM!', { fx: 'crush' }),
      S('Palmas Trovejantes', 'breath', '#bbf7d0', 'BOOOM!'),
    ],
  },
  spiderman: {
    rps: 'tesoura',
    stars: 3,
    strikes: [
      S('Bola de Teia', 'projectile', '#f8fafc', 'THWIP!', { shape: 'web', fx: 'stuck' }),
      S('Chute na Teia', 'punch', '#dc2626', 'BAM!'),
      S('Rajada de Teias', 'projectile', '#e2e8f0', 'THWIP-THWIP!', { shape: 'web', count: 3, fx: 'stuck' }),
    ],
  },
  wolverine: {
    rps: 'tesoura',
    stars: 4,
    strikes: [
      S('Garras', 'slash', '#e2e8f0', 'SNIKT!'),
      S('Corte em X', 'slash', '#fde047', 'SLASH!', { count: 2 }),
      S('Pulo Berserker', 'punch', '#facc15', 'RAAARGH!'),
    ],
  },
  cyclops: {
    rps: 'papel',
    stars: 3,
    strikes: [
      S('Rajada Óptica', 'beam', '#ef4444', 'ZOOOM!'),
      S('Rajada Larga', 'beam', '#f87171', 'VRRRMM!', { wide: true }),
      S('Ricochete', 'bolt', '#fb7185', 'ZING!', { fx: 'burn' }),
    ],
  },
  // ---------- Marvel vilões ----------
  thanos: {
    rps: 'pedra',
    stars: 5,
    strikes: [
      S('Estalo', 'snap', '#a855f7', 'SNAP!', { fx: 'dust' }),
      S('Raio da Manopla', 'beam', '#c084fc', 'VRAAAM!', { wide: true }),
      S('Soco Titânico', 'punch', '#7c3aed', 'BOOM!'),
    ],
  },
  venom: {
    rps: 'pedra',
    stars: 4,
    strikes: [
      S('Tentáculos', 'projectile', '#1e293b', 'SHLUK!', { shape: 'tentacle', fx: 'stuck' }),
      S('Mordida', 'punch', '#111827', 'CHOMP!', { shape: 'jaws' }),
      S('Gosma', 'breath', '#334155', 'SPLAT!', { fx: 'wet' }),
    ],
  },
  magneto: {
    rps: 'papel',
    stars: 4,
    strikes: [
      S('Chuva de Metal', 'projectile', '#94a3b8', 'KLANG!', { shape: 'metal', count: 4 }),
      S('Onda Magnética', 'breath', '#c084fc', 'WHUMM!'),
      S('Esmagar', 'projectile', '#cbd5e1', 'KRUNCH!', { shape: 'metal', count: 2, fx: 'crush' }),
    ],
  },
  drdoom: {
    rps: 'papel',
    stars: 4,
    strikes: [
      S('Raio Místico', 'bolt', '#4ade80', 'ZAP!', { fx: 'shock' }),
      S('Feixe da Manopla', 'beam', '#22c55e', 'VRRRM!'),
      S('Doombots', 'projectile', '#64748b', 'BLAM!', { shape: 'orb', count: 3 }),
    ],
  },
  loki: {
    rps: 'papel',
    stars: 3,
    strikes: [
      S('Adagas', 'projectile', '#facc15', 'SHINK!', { shape: 'dagger', count: 3, fx: 'cut' }),
      S('Ilusão Verde', 'breath', '#22c55e', 'FWOOSH!'),
      S('Feixe do Cetro', 'beam', '#a3e635', 'VRRRM!'),
    ],
  },
  greengoblin: {
    rps: 'tesoura',
    stars: 3,
    strikes: [
      S('Bomba de Abóbora', 'projectile', '#f97316', 'KA-BOOM!', { shape: 'bomb', fx: 'burn' }),
      S('Lâminas-Morcego', 'projectile', '#a3e635', 'SHINK!', { shape: 'bat', count: 3, fx: 'cut' }),
      S('Rasante no Planador', 'punch', '#16a34a', 'WHOOSH!'),
    ],
  },
  // ---------- DC heróis ----------
  superman: {
    rps: 'pedra',
    stars: 5,
    strikes: [
      S('Soco Voador', 'punch', '#2563eb', 'POW!'),
      S('Sopro Congelante', 'breath', '#bae6fd', 'FWOOOSH!', { fx: 'freeze' }),
      S('Visão de Calor', 'beam', '#ef4444', 'ZZZAP!', { double: true, fx: 'burn' }),
    ],
  },
  batman: {
    rps: 'tesoura',
    stars: 4,
    strikes: [
      S('Batarangue', 'projectile', '#1f2937', 'WHAM!', { shape: 'batarang' }),
      S('Bomba de Fumaça', 'breath', '#64748b', 'POOF!'),
      S('Soco no Escuro', 'punch', '#facc15', 'BAM!'),
    ],
  },
  wonderwoman: {
    rps: 'pedra',
    stars: 4,
    strikes: [
      S('Laço da Verdade', 'projectile', '#facc15', 'WHIP!', { shape: 'lasso', fx: 'stuck' }),
      S('Braceletes', 'breath', '#fef08a', 'KLANG!'),
      S('Espada', 'slash', '#e2e8f0', 'SHING!'),
    ],
  },
  flash: {
    rps: 'papel',
    stars: 3,
    strikes: [
      S('Mil Socos', 'punch', '#facc15', 'POW-POW-POW!', { count: 5 }),
      S('Raio Arremessado', 'bolt', '#fde047', 'KZZAP!', { fx: 'shock' }),
      S('Tornado', 'breath', '#fef08a', 'WHOOOSH!'),
    ],
  },
  greenlantern: {
    rps: 'papel',
    stars: 4,
    strikes: [
      S('Punho de Luz', 'punch', '#22c55e', 'BLAM!'),
      S('Raio do Anel', 'beam', '#4ade80', 'VRRRM!'),
      S('Martelo Verde', 'sky', '#22c55e', 'KRASH!', { shape: 'hammer', fx: 'crush' }),
    ],
  },
  aquaman: {
    rps: 'pedra',
    stars: 3,
    strikes: [
      S('Onda Gigante', 'breath', '#38bdf8', 'SPLAAASH!', { fx: 'wet' }),
      S('Tridente', 'projectile', '#facc15', 'THUNK!', { shape: 'trident' }),
      S('Tubarão', 'projectile', '#64748b', 'CHOMP!', { shape: 'shark' }),
    ],
  },
  robin: {
    rps: 'tesoura',
    stars: 2,
    strikes: [
      S('Bastão', 'projectile', '#facc15', 'WHACK!', { shape: 'staff' }),
      S('Chute Acrobático', 'punch', '#16a34a', 'BAM!'),
      S('Mini-Batarangues', 'projectile', '#ef4444', 'SHINK!', { shape: 'batarang', count: 3 }),
    ],
  },
  // ---------- DC vilões ----------
  joker: {
    rps: 'papel',
    stars: 2,
    strikes: [
      S('Flor de Ácido', 'breath', '#84cc16', 'SPRITZ!', { fx: 'wet' }),
      S('Carta Explosiva', 'projectile', '#f8fafc', 'KA-BOOM!', { shape: 'card', fx: 'burn' }),
      S('Caixinha-Surpresa', 'punch', '#a855f7', 'HA HA!', { shape: 'boxglove' }),
    ],
  },
  darkseid: {
    rps: 'papel',
    stars: 5,
    strikes: [
      S('Raios Ômega', 'beam', '#ef4444', 'VRAAAM!', { double: true, fx: 'burn' }),
      S('Mão Esmagadora', 'punch', '#6b7280', 'KRUNCH!'),
      S('Parademônios', 'sky', '#78716c', 'SKREEE!', { shape: 'orb', count: 3 }),
    ],
  },
  lexluthor: {
    rps: 'tesoura',
    stars: 3,
    strikes: [
      S('Raio de Kryptonita', 'beam', '#4ade80', 'ZZZAP!', { fx: 'burn' }),
      S('Mísseis', 'projectile', '#22c55e', 'KA-BOOM!', { shape: 'missile', count: 3, fx: 'burn' }),
      S('Soco da Armadura', 'punch', '#16a34a', 'KLANG!'),
    ],
  },
  harleyquinn: {
    rps: 'tesoura',
    stars: 2,
    strikes: [
      S('Marretada', 'punch', '#ef4444', 'BONK!', { shape: 'mallet' }),
      S('Taco Arremessado', 'projectile', '#f8fafc', 'THWACK!', { shape: 'staff' }),
      S('Confete Explosivo', 'projectile', '#f472b6', 'POP-POP!', { shape: 'star', count: 5 }),
    ],
  },
  blackadam: {
    rps: 'pedra',
    stars: 4,
    strikes: [
      S('Raio SHAZAM', 'sky', '#fde047', 'SHAZAM!', { shape: 'bolt', fx: 'shock' }),
      S('Soco Relâmpago', 'punch', '#facc15', 'KA-POW!'),
      S('Tempestade de Areia', 'breath', '#d6a35c', 'FWOOOSH!'),
    ],
  },
  deathstroke: {
    rps: 'tesoura',
    stars: 3,
    strikes: [
      S('Corte de Espada', 'slash', '#f97316', 'SHINK!'),
      S('Tiro de Precisão', 'beam', '#fb923c', 'BANG!'),
      S('Duas Espadas', 'slash', '#fdba74', 'SLASH!', { count: 2 }),
    ],
  },
};

// Um capanga para cada vilão: cartas fracas (1 ou 2 estrelas) que aumentam o baralho.
const HENCHMEN_RAW: Omit<DuelCard, 'base' | 'vel'>[] = [
  {
    id: 'h_chitauri',
    name: 'Soldado Chitauri',
    universe: 'marvel',
    side: 'henchman',
    boss: 'thanos',
    rps: 'tesoura',
    stars: 2,
    speed: 1.0,
    colors: { primary: '#475569', secondary: '#a16207', accent: '#38bdf8', skin: '#94a3b8' },
    strikes: [
      S('Lança de Energia', 'beam', '#38bdf8', 'ZZAP!'),
      S('Disparo Chitauri', 'projectile', '#7dd3fc', 'PEW-PEW!', { shape: 'orb', count: 3 }),
      S('Investida', 'punch', '#64748b', 'BAM!'),
    ],
  },
  {
    id: 'h_simbionte',
    name: 'Simbionte',
    universe: 'marvel',
    side: 'henchman',
    boss: 'venom',
    rps: 'pedra',
    stars: 1,
    speed: 1.1,
    colors: { primary: '#111827', secondary: '#f8fafc', accent: '#ef4444', skin: '#111827' },
    strikes: [
      S('Gosma', 'breath', '#1f2937', 'SPLAT!', { fx: 'wet' }),
      S('Tentáculo', 'projectile', '#111827', 'SHLUK!', { shape: 'tentacle', fx: 'stuck' }),
      S('Mordidinha', 'punch', '#111827', 'NHAC!', { shape: 'jaws' }),
    ],
  },
  {
    id: 'h_acolito',
    name: 'Acólito',
    universe: 'marvel',
    side: 'henchman',
    boss: 'magneto',
    rps: 'papel',
    stars: 2,
    speed: 1.1,
    colors: { primary: '#7e22ce', secondary: '#dc2626', accent: '#e9d5ff', skin: '#f1c29b' },
    strikes: [
      S('Rajada Mutante', 'beam', '#e879f9', 'ZOOM!'),
      S('Parafusos Voadores', 'projectile', '#94a3b8', 'KLINK!', { shape: 'metal', count: 3 }),
      S('Empurrão Psíquico', 'breath', '#c084fc', 'WHUMM!'),
    ],
  },
  {
    id: 'h_doombot',
    name: 'Doombot',
    universe: 'marvel',
    side: 'henchman',
    boss: 'drdoom',
    rps: 'tesoura',
    stars: 2,
    speed: 0.9,
    colors: { primary: '#64748b', secondary: '#15803d', accent: '#4ade80', skin: '#94a3b8' },
    strikes: [
      S('Raio do Visor', 'beam', '#4ade80', 'BZZT!'),
      S('Soco de Metal', 'punch', '#94a3b8', 'KLANG!'),
      S('Choque', 'bolt', '#86efac', 'ZAP!', { fx: 'shock' }),
    ],
  },
  {
    id: 'h_gigantegelo',
    name: 'Gigante de Gelo',
    universe: 'marvel',
    side: 'henchman',
    boss: 'loki',
    rps: 'pedra',
    stars: 2,
    speed: 0.85,
    colors: { primary: '#1e3a8a', secondary: '#bae6fd', accent: '#ef4444', skin: '#3b82f6' },
    strikes: [
      S('Sopro de Gelo', 'breath', '#bae6fd', 'FWOOSH!', { fx: 'freeze' }),
      S('Bola de Neve', 'projectile', '#e0f2fe', 'PLOFT!', { shape: 'snowball', fx: 'freeze' }),
      S('Pisão Gelado', 'quake', '#7dd3fc', 'KRAAACK!', { fx: 'freeze' }),
    ],
  },
  {
    id: 'h_duendinho',
    name: 'Capanga Duende',
    universe: 'marvel',
    side: 'henchman',
    boss: 'greengoblin',
    rps: 'tesoura',
    stars: 1,
    speed: 1.2,
    colors: { primary: '#16a34a', secondary: '#7e22ce', accent: '#f97316', skin: '#4ade80' },
    strikes: [
      S('Bombinha', 'projectile', '#f97316', 'POF!', { shape: 'bomb', fx: 'burn' }),
      S('Morceguinho', 'projectile', '#a3e635', 'SHINK!', { shape: 'bat' }),
      S('Cabeçada', 'punch', '#16a34a', 'TOINC!'),
    ],
  },
  {
    id: 'h_palhaco',
    name: 'Palhaço Capanga',
    universe: 'dc',
    side: 'henchman',
    boss: 'joker',
    rps: 'tesoura',
    stars: 1,
    speed: 1.0,
    colors: { primary: '#7e22ce', secondary: '#16a34a', accent: '#f8fafc', skin: '#f8fafc' },
    strikes: [
      S('Torta na Cara', 'projectile', '#fef3c7', 'SPLAT!', { shape: 'orb', fx: 'wet' }),
      S('Buzina', 'breath', '#fde047', 'FOOOM!'),
      S('Luva de Mola', 'punch', '#ef4444', 'BOING!', { shape: 'boxglove' }),
    ],
  },
  {
    id: 'h_parademonio',
    name: 'Parademônio',
    universe: 'dc',
    side: 'henchman',
    boss: 'darkseid',
    rps: 'papel',
    stars: 2,
    speed: 1.15,
    colors: { primary: '#57534e', secondary: '#16a34a', accent: '#ef4444', skin: '#78716c' },
    strikes: [
      S('Rasante', 'punch', '#78716c', 'SKREEE!'),
      S('Tiro de Apokolips', 'beam', '#f97316', 'ZRRAP!'),
      S('Ataque do Céu', 'sky', '#57534e', 'KRASH!', { shape: 'orb' }),
    ],
  },
  {
    id: 'h_lexbot',
    name: 'Robô LexCorp',
    universe: 'dc',
    side: 'henchman',
    boss: 'lexluthor',
    rps: 'tesoura',
    stars: 2,
    speed: 0.95,
    colors: { primary: '#166534', secondary: '#a855f7', accent: '#4ade80', skin: '#94a3b8' },
    strikes: [
      S('Míssil', 'projectile', '#22c55e', 'BOOM!', { shape: 'missile', fx: 'burn' }),
      S('Laser Verde', 'beam', '#4ade80', 'BZZZT!'),
      S('Soco Robótico', 'punch', '#64748b', 'KLANG!'),
    ],
  },
  {
    id: 'h_hiena',
    name: 'Hiena',
    universe: 'dc',
    side: 'henchman',
    boss: 'harleyquinn',
    rps: 'pedra',
    stars: 1,
    speed: 1.3,
    colors: { primary: '#a8a29e', secondary: '#57534e', accent: '#ef4444', skin: '#d6d3d1' },
    strikes: [
      S('Mordida', 'punch', '#78716c', 'NHAC!', { shape: 'jaws' }),
      S('Risada', 'breath', '#fde68a', 'HI HI HI!'),
      S('Pulo', 'punch', '#a8a29e', 'BAM!'),
    ],
  },
  {
    id: 'h_kahndaq',
    name: 'Guarda de Kahndaq',
    universe: 'dc',
    side: 'henchman',
    boss: 'blackadam',
    rps: 'pedra',
    stars: 1,
    speed: 1.0,
    colors: { primary: '#1c1917', secondary: '#facc15', accent: '#fde047', skin: '#b45309' },
    strikes: [
      S('Lança', 'projectile', '#facc15', 'THUNK!', { shape: 'trident' }),
      S('Areia nos Olhos', 'breath', '#d6a35c', 'FSSSH!'),
      S('Escudada', 'punch', '#a16207', 'BONK!'),
    ],
  },
  {
    id: 'h_mercenario',
    name: 'Mercenário',
    universe: 'dc',
    side: 'henchman',
    boss: 'deathstroke',
    rps: 'tesoura',
    stars: 1,
    speed: 1.05,
    colors: { primary: '#1f2937', secondary: '#ea580c', accent: '#fb923c', skin: '#f1c29b' },
    strikes: [
      S('Rajada', 'projectile', '#fb923c', 'RA-TA-TA!', { shape: 'orb', count: 4 }),
      S('Faca', 'slash', '#e2e8f0', 'SHINK!'),
      S('Granada', 'projectile', '#4d7c0f', 'KA-BOOM!', { shape: 'bomb', fx: 'burn' }),
    ],
  },
];

/** Converte a velocidade do personagem em raios (1 a 5) para a carta. */
export function speedToVel(speed: number): number {
  if (speed < 0.95) return 1;
  if (speed < 1.1) return 2;
  if (speed < 1.2) return 3;
  if (speed < 1.3) return 4;
  return 5;
}

const HENCHMEN: DuelCard[] = HENCHMEN_RAW.map((h) => ({ ...h, base: h.id, vel: speedToVel(h.speed) }));

// Título das variações de tipo: cada personagem tem a carta principal e mais duas.
export const VARIANT_TITLE: Record<RpsType, string> = {
  pedra: 'Colosso',
  papel: 'Místico',
  tesoura: 'Tático',
};

const RPS_ALL: RpsType[] = ['pedra', 'papel', 'tesoura'];

export const DUEL_CARDS: DuelCard[] = [
  ...Object.entries(CHAR_DUEL).flatMap(([id, d]) => {
    const c = CHARACTER_MAP[id];
    return RPS_ALL.map((rps): DuelCard => {
      const main = rps === d.rps;
      return {
        id: main ? id : `${id}__${rps}`,
        base: id,
        name: c.name,
        variant: main ? undefined : VARIANT_TITLE[rps],
        universe: c.universe,
        side: c.side,
        rps,
        // a versão principal é a mais forte; as variações perdem uma estrela
        stars: main ? d.stars : Math.max(1, d.stars - 1),
        speed: c.speed,
        vel: speedToVel(c.speed),
        colors: c.colors,
        strikes: d.strikes,
      };
    });
  }),
  // Capangas também em 3 versões (a principal + duas com os outros tipos; mesmas estrelas).
  ...HENCHMEN.flatMap((h) =>
    RPS_ALL.map((rps): DuelCard =>
      rps === h.rps ? h : { ...h, id: `${h.id}__${rps}`, rps, variant: VARIANT_TITLE[rps] },
    ),
  ),
];

export const DUEL_MAP: Record<string, DuelCard> = Object.fromEntries(DUEL_CARDS.map((c) => [c.id, c]));

// ===================== Encontros temáticos =====================

export type EncounterRule =
  | { kind: 'winner'; id: string } // esse personagem sempre vence
  | { kind: 'speed' } // vence o mais rápido
  | { kind: 'tie' } // ninguém perde: os dois saem
  | { kind: 'normal' }; // regra normal (só dá bônus)

export interface Encounter {
  id: string;
  a: string;
  b: string; // '*' = qualquer um
  title: string;
  line: string; // explicação mostrada depois do duelo
  rule: EncounterRule;
  bonus?: number; // ouro extra ao acertar
  strike?: { id: string; idx: number }; // golpe fixo do vencedor
  gem?: boolean; // Joia do Infinito quando o Thanos perde
  buff?: boolean; // vencedor ganha +1 estrela no próximo duelo
}

const BOSS_ENCOUNTERS: Encounter[] = HENCHMEN.map((h) => ({
  id: `chefe_${h.boss}`,
  a: h.boss!,
  b: h.id,
  title: 'O CHEFE MANDA!',
  line: `${h.name} nunca vence o próprio chefe.`,
  rule: { kind: 'winner', id: h.boss! },
  bonus: 10,
}));

export const ENCOUNTERS: Encounter[] = [
  {
    id: 'arqui',
    a: 'batman',
    b: 'joker',
    title: 'ARQUI-INIMIGOS!',
    line: 'O Batman sempre vence o Coringa. Ouro extra!',
    rule: { kind: 'winner', id: 'batman' },
    bonus: 25,
  },
  {
    id: 'kripto',
    a: 'superman',
    b: 'lexluthor',
    title: 'KRYPTONITA!',
    line: 'A kryptonita deixa o Superman fraco: o Lex vence!',
    rule: { kind: 'winner', id: 'lexluthor' },
    strike: { id: 'lexluthor', idx: 0 },
    bonus: 25,
  },
  {
    id: 'irmaos',
    a: 'thor',
    b: 'loki',
    title: 'BRIGA DE IRMÃOS',
    line: 'Irmãos brigam, mas ninguém perde. Os dois saem!',
    rule: { kind: 'tie' },
    bonus: 15,
  },
  {
    id: 'maisforte',
    a: 'hulk',
    b: 'thor',
    title: 'QUEM É O MAIS FORTE?',
    line: 'Hulk e Thor querem saber quem é o mais forte. Acertou? Vale uma cápsula!',
    rule: { kind: 'normal' },
    bonus: 100,
  },
  {
    id: 'corrida',
    a: 'flash',
    b: 'superman',
    title: 'A GRANDE CORRIDA',
    line: 'Aqui vale a velocidade: o Flash é o mais rápido!',
    rule: { kind: 'speed' },
    bonus: 25,
  },
  {
    id: 'metal_ferro',
    a: 'magneto',
    b: 'ironman',
    title: 'METAL!',
    line: 'Armadura de metal? O Magneto controla!',
    rule: { kind: 'winner', id: 'magneto' },
    strike: { id: 'magneto', idx: 2 },
    bonus: 20,
  },
  {
    id: 'metal_garras',
    a: 'magneto',
    b: 'wolverine',
    title: 'METAL!',
    line: 'Garras de metal? O Magneto controla!',
    rule: { kind: 'winner', id: 'magneto' },
    strike: { id: 'magneto', idx: 2 },
    bonus: 20,
  },
  {
    id: 'simbionte',
    a: 'spiderman',
    b: 'venom',
    title: 'SIMBIONTE!',
    line: 'Quem vencer fica com +1 estrela no próximo duelo!',
    rule: { kind: 'normal' },
    buff: true,
    bonus: 15,
  },
  {
    id: 'melhores',
    a: 'batman',
    b: 'superman',
    title: 'MELHORES INIMIGOS',
    line: 'Batman e Superman frente a frente! Ouro extra.',
    rule: { kind: 'normal' },
    bonus: 20,
  },
  {
    id: 'guerracivil',
    a: 'capamerica',
    b: 'ironman',
    title: 'GUERRA CIVIL',
    line: 'Capitão e Homem de Ferro em lados opostos! Ouro extra.',
    rule: { kind: 'normal' },
    bonus: 20,
  },
  {
    id: 'dupla',
    a: 'batman',
    b: 'robin',
    title: 'DUPLA DINÂMICA',
    line: 'Parceiros não brigam! Ninguém perde.',
    rule: { kind: 'tie' },
    bonus: 15,
  },
  {
    id: 'pudim',
    a: 'joker',
    b: 'harleyquinn',
    title: 'DUPLA DO CAOS',
    line: 'Os dois são parceiros! Ninguém perde.',
    rule: { kind: 'tie' },
    bonus: 15,
  },
  {
    id: 'amigos',
    a: 'flash',
    b: 'greenlantern',
    title: 'MELHORES AMIGOS',
    line: 'Amigos não brigam! Ninguém perde.',
    rule: { kind: 'tie' },
    bonus: 15,
  },
  {
    id: 'rivaisx',
    a: 'cyclops',
    b: 'wolverine',
    title: 'RIVAIS X',
    line: 'Ciclope e Wolverine nunca se deram bem! Ouro extra.',
    rule: { kind: 'normal' },
    bonus: 20,
  },
  {
    id: 'apokolips',
    a: 'darkseid',
    b: 'superman',
    title: 'APOKOLIPS!',
    line: 'Darkseid quer dominar a Terra! Ouro extra.',
    rule: { kind: 'normal' },
    bonus: 20,
  },
  {
    id: 'genios',
    a: 'drdoom',
    b: 'ironman',
    title: 'GÊNIOS DO METAL',
    line: 'Os dois gênios da armadura se enfrentam! Ouro extra.',
    rule: { kind: 'normal' },
    bonus: 20,
  },
  ...BOSS_ENCOUNTERS,
  {
    id: 'joia',
    a: 'thanos',
    b: '*',
    title: 'JOIA DO INFINITO',
    line: 'Quem vence o Thanos ganha uma Joia! Junte 6.',
    rule: { kind: 'normal' },
    gem: true,
  },
];

/** Duas versões do mesmo personagem na arena. */
export const MIRROR_ENCOUNTER: Encounter = {
  id: 'espelho',
  a: '*',
  b: '*',
  title: 'DUELO NO ESPELHO',
  line: 'Duas versões do mesmo personagem! Ouro extra.',
  rule: { kind: 'normal' },
  bonus: 20,
};

export function findEncounter(a: DuelCard, b: DuelCard): Encounter | null {
  if (a.base === b.base) return MIRROR_ENCOUNTER;
  for (const e of ENCOUNTERS) {
    if (e.b === '*') continue;
    if ((e.a === a.base && e.b === b.base) || (e.a === b.base && e.b === a.base)) return e;
  }
  return ENCOUNTERS.find((e) => e.b === '*' && (e.a === a.base || e.a === b.base)) || null;
}

/** Encontros que entram no álbum (o da joia vale uma vez, igual aos outros). */
export const ALBUM_ENCOUNTERS = [...ENCOUNTERS, MIRROR_ENCOUNTER];

// ===================== Quem vence =====================

export type DuelReason = 'rps' | 'stars' | 'speed' | 'encounter' | 'tie';

export interface DuelOutcome {
  winner: 0 | 1 | null; // null = ninguém perde
  reason: DuelReason;
  encounter: Encounter | null;
  stars: [number, number];
}

export function resolveDuel(a: DuelCard, b: DuelCard, buff: [number, number] = [0, 0]): DuelOutcome {
  const stars: [number, number] = [a.stars + buff[0], b.stars + buff[1]];
  const enc = findEncounter(a, b);
  if (enc) {
    const r = enc.rule;
    if (r.kind === 'winner') return { winner: r.id === a.base ? 0 : 1, reason: 'encounter', encounter: enc, stars };
    if (r.kind === 'tie') return { winner: null, reason: 'encounter', encounter: enc, stars };
    if (r.kind === 'speed')
      return { winner: a.vel >= b.vel ? 0 : 1, reason: 'encounter', encounter: enc, stars };
  }
  if (a.rps !== b.rps) {
    return { winner: RPS_BEATS[a.rps] === b.rps ? 0 : 1, reason: 'rps', encounter: enc, stars };
  }
  if (stars[0] !== stars[1]) return { winner: stars[0] > stars[1] ? 0 : 1, reason: 'stars', encounter: enc, stars };
  if (a.vel !== b.vel) return { winner: a.vel > b.vel ? 0 : 1, reason: 'speed', encounter: enc, stars };
  return { winner: null, reason: 'tie', encounter: enc, stars };
}

// ===================== Regras por dificuldade =====================

export interface DuelDifficulty {
  lives: number;
  target: number; // campanha: inimigos a derrotar
  timer?: number; // segundos para escolher (só no Insano)
}

export const DUEL_DIFFICULTY: Record<string, DuelDifficulty> = {
  easy: { lives: 5, target: 8 },
  normal: { lives: 3, target: 12 },
  hard: { lives: 3, target: 18 },
  multiverse: { lives: 2, target: 25 },
  insane: { lives: 1, target: 30, timer: 4 },
};

// ===================== Chefes finais =====================

export type BossMechanic = 'cups' | 'armor' | 'bots' | 'omega';

export interface BossDef {
  id: string; // id do personagem
  name: string;
  title: string;
  mechanic: BossMechanic;
  color: string;
  howTo: string; // dica curta mostrada na entrada
}

export const BOSSES: BossDef[] = [
  {
    id: 'joker',
    name: 'CORINGA',
    title: 'O jogo dos copos',
    mechanic: 'cups',
    color: '#a855f7',
    howTo: 'Olhe bem a carta certa: ele vai embaralhar!',
  },
  {
    id: 'lexluthor',
    name: 'LEX LUTHOR',
    title: 'A armadura em pedaços',
    mechanic: 'armor',
    color: '#22c55e',
    howTo: 'Quebre as 3 partes da armadura, uma de cada vez!',
  },
  {
    id: 'drdoom',
    name: 'DOUTOR DESTINO',
    title: 'Os Doombots',
    mechanic: 'bots',
    color: '#4ade80',
    howTo: 'Só um Destino é de verdade: o de olhos brilhando!',
  },
  {
    id: 'darkseid',
    name: 'DARKSEID',
    title: 'Os Raios Ômega',
    mechanic: 'omega',
    color: '#ef4444',
    howTo: 'Seja rápido: o raio destrói a carta que ele mira!',
  },
];

export const BOSS_MAP: Record<string, BossDef> = Object.fromEntries(BOSSES.map((b) => [b.id, b]));

/** Chefes de cada dificuldade (sorteados no fim da Campanha). */
export const BOSS_POOL: Record<string, string[]> = {
  easy: ['joker', 'lexluthor'],
  normal: ['drdoom', 'darkseid'],
  hard: ['joker', 'lexluthor', 'drdoom', 'darkseid'],
  multiverse: ['joker', 'lexluthor', 'drdoom', 'darkseid'],
  insane: ['joker', 'lexluthor', 'drdoom', 'darkseid'],
};

/** Vida do chefe (blocos) por dificuldade. */
export const BOSS_HP: Record<string, number> = { easy: 3, normal: 5, hard: 7, multiverse: 9, insane: 11 };

/** O que acontece quando um herói ataca o chefe de um tipo. */
export function bossClash(hero: RpsType, boss: RpsType): 'hit' | 'block' | 'miss' {
  if (hero === boss) return 'block';
  return RPS_BEATS[hero] === boss ? 'hit' : 'miss';
}

/** Tipo que vence o tipo dado. */
export function counterOf(t: RpsType): RpsType {
  return (Object.keys(RPS_BEATS) as RpsType[]).find((k) => RPS_BEATS[k] === t)!;
}
