export type Universe = 'marvel' | 'dc';
export type Side = 'hero' | 'villain';
export type PowerSoundProfile =
  | 'laser'
  | 'heavy'
  | 'slash'
  | 'lightning'
  | 'web_bio'
  | 'gadget'
  | 'magic'
  | 'water';

export type GameModeId =
  | 'tower_defense'
  | 'bullet_heaven'
  | 'battle_push'
  | 'slingshot'
  | 'tap_smash'
  | 'rescue';

export interface CharacterColors {
  primary: string;
  secondary: string;
  accent: string;
  skin: string;
  hair?: string;
}

export interface CharacterDef {
  id: string;
  apiId: number;
  name: string;
  universe: Universe;
  side: Side;
  colors: CharacterColors;
  cost: number; // Energy cost in TD & Battle Push
  hp: number;
  dmg: number;
  speed: number;
  soundProfile: PowerSoundProfile;
  tapTitle: string;
  tapDesc: string;
  swipeTitle: string;
  swipeDesc: string;
  ultTitle: string;
  ultDesc: string;
}

export const CHARACTERS: CharacterDef[] = [
  // ===================== MARVEL HEROES (7) =====================
  {
    id: 'ironman',
    apiId: 346,
    name: 'Homem de Ferro',
    universe: 'marvel',
    side: 'hero',
    colors: { primary: '#d91e2a', secondary: '#f5b82e', accent: '#38f2ff', skin: '#f5b82e' },
    cost: 40,
    hp: 130,
    dmg: 26,
    speed: 1.15,
    soundProfile: 'laser',
    tapTitle: 'Repulsor + Mini-Mísseis',
    tapDesc: 'Raio repulsor azul/branco + 3 mini-mísseis a cada 3 toques.',
    swipeTitle: 'Unibeam Contínuo',
    swipeDesc: 'Feixe laser contínuo cortando a linha arrastada.',
    ultTitle: 'Legião de Ferro',
    ultDesc: 'Múltiplos lasers orbitais varrem toda a arena.',
  },
  {
    id: 'capamerica',
    apiId: 149,
    name: 'Capitão América',
    universe: 'marvel',
    side: 'hero',
    colors: { primary: '#1d4ed8', secondary: '#dc2626', accent: '#f8fafc', skin: '#f1c29b' },
    cost: 35,
    hp: 165,
    dmg: 23,
    speed: 1.1,
    soundProfile: 'gadget',
    tapTitle: 'Escudo Ricochete',
    tapDesc: 'Escudo de Vibranium ricocheteia em até 3 inimigos.',
    swipeTitle: 'Investida de Escudo',
    swipeDesc: 'Avanço frontal empurrando toda a fila de inimigos.',
    ultTitle: 'Escudo Supersônico',
    ultDesc: 'Escudo gigante rebate freneticamente pela arena inteira.',
  },
  {
    id: 'thor',
    apiId: 659,
    name: 'Thor',
    universe: 'marvel',
    side: 'hero',
    colors: { primary: '#2b3a55', secondary: '#dc2626', accent: '#67e8f9', skin: '#f2c6a0', hair: '#fde047' },
    cost: 50,
    hp: 175,
    dmg: 32,
    speed: 1.0,
    soundProfile: 'lightning',
    tapTitle: 'Relâmpago de Asgard',
    tapDesc: 'Raio cai diretamente do céu no ponto tocado.',
    swipeTitle: 'Arremesso do Mjolnir',
    swipeDesc: 'Mjolnir atravessa inimigos na ida e volta.',
    ultTitle: 'Deus do Trovão',
    ultDesc: 'Tempestade de raios em cadeia eletrocuta todos.',
  },
  {
    id: 'hulk',
    apiId: 332,
    name: 'Hulk',
    universe: 'marvel',
    side: 'hero',
    colors: { primary: '#22c55e', secondary: '#7e22ce', accent: '#86efac', skin: '#22c55e', hair: '#111827' },
    cost: 55,
    hp: 240,
    dmg: 36,
    speed: 0.9,
    soundProfile: 'heavy',
    tapTitle: 'Punhos Esmagadores',
    tapDesc: 'Dois punhos verdes descem deixando rachaduras permanentes.',
    swipeTitle: 'Onda Sísmica',
    swipeDesc: 'Terremoto linear arremessa e atordoa a horda.',
    ultTitle: 'Hulk Esmaga!',
    ultDesc: 'Thunderclap colossal pulveriza todos os inimigos.',
  },
  {
    id: 'spiderman',
    apiId: 620,
    name: 'Homem-Aranha',
    universe: 'marvel',
    side: 'hero',
    colors: { primary: '#e11d48', secondary: '#1d4ed8', accent: '#ffffff', skin: '#e11d48' },
    cost: 30,
    hp: 120,
    dmg: 22,
    speed: 1.35,
    soundProfile: 'web_bio',
    tapTitle: 'Bola de Teia',
    tapDesc: 'Prende e desacelera inimigos no ponto tocado.',
    swipeTitle: 'Puxão Aracnídeo',
    swipeDesc: 'Puxa inimigos próximos para o centro do impacto.',
    ultTitle: 'Tempestade de Teias',
    ultDesc: 'Imobiliza e esmaga a arena inteira com teias.',
  },
  {
    id: 'wolverine',
    apiId: 717,
    name: 'Wolverine',
    universe: 'marvel',
    side: 'hero',
    colors: { primary: '#facc15', secondary: '#1d4ed8', accent: '#e2e8f0', skin: '#f1c29b', hair: '#0f172a' },
    cost: 40,
    hp: 185,
    dmg: 30,
    speed: 1.25,
    soundProfile: 'slash',
    tapTitle: 'Garras de Adamantium',
    tapDesc: '3 cortes brilhantes de garra no local com faíscas.',
    swipeTitle: 'Rasgo Veloz',
    swipeDesc: 'Corte feroz em linha atravessando múltiplos alvos.',
    ultTitle: 'Fúria Berserker',
    ultDesc: 'Tela vermelha com dezenas de cortes supersônicos.',
  },
  {
    id: 'cyclops',
    apiId: 196,
    name: 'Ciclope',
    universe: 'marvel',
    side: 'hero',
    colors: { primary: '#1e3a8a', secondary: '#facc15', accent: '#ff1e38', skin: '#f1c29b', hair: '#78350f' },
    cost: 35,
    hp: 125,
    dmg: 28,
    speed: 1.1,
    soundProfile: 'laser',
    tapTitle: 'Feixe Ótico Rubi',
    tapDesc: 'Rajada vermelha de concussão empurrando inimigos.',
    swipeTitle: 'Varredura em Leque',
    swipeDesc: 'Leque laser rubi varre uma grande área.',
    ultTitle: 'Rajada Ótica Máxima',
    ultDesc: 'Coluna rubi gigante desintegra toda a pista.',
  },

  // ===================== MARVEL VILLAINS (6) =====================
  {
    id: 'thanos',
    apiId: 655,
    name: 'Thanos',
    universe: 'marvel',
    side: 'villain',
    colors: { primary: '#7e22ce', secondary: '#eab308', accent: '#c084fc', skin: '#9333ea' },
    cost: 65,
    hp: 250,
    dmg: 38,
    speed: 0.88,
    soundProfile: 'heavy',
    tapTitle: 'Joia do Poder',
    tapDesc: 'Explosão roxa de energia cósmica no local tocado.',
    swipeTitle: 'Onda Gravitacional',
    swipeDesc: 'Esmaga e arrasta a fileira de inimigos.',
    ultTitle: 'O Estalo',
    ultDesc: 'Flash branco desintegra metade dos inimigos comuns.',
  },
  {
    id: 'venom',
    apiId: 687,
    name: 'Venom',
    universe: 'marvel',
    side: 'villain',
    colors: { primary: '#111827', secondary: '#f8fafc', accent: '#ef4444', skin: '#111827' },
    cost: 45,
    hp: 200,
    dmg: 29,
    speed: 1.15,
    soundProfile: 'web_bio',
    tapTitle: 'Tentáculos Simbiontes',
    tapDesc: 'Tentáculos negros mordem alvos e recuperam HP.',
    swipeTitle: 'Chicotada Simbionte',
    swipeDesc: 'Golpe elástico negro que fere e puxa a fila.',
    ultTitle: 'Nós Somos Venom',
    ultDesc: 'Mandíbula colossal devora o centro da arena.',
  },
  {
    id: 'magneto',
    apiId: 423,
    name: 'Magneto',
    universe: 'marvel',
    side: 'villain',
    colors: { primary: '#b91c1c', secondary: '#7e22ce', accent: '#94a3b8', skin: '#f1c29b', hair: '#e2e8f0' },
    cost: 45,
    hp: 145,
    dmg: 31,
    speed: 1.05,
    soundProfile: 'gadget',
    tapTitle: 'Estilhaços Metálicos',
    tapDesc: 'Lanças de metal perfuram a linha inimiga.',
    swipeTitle: 'Vórtice Magnético',
    swipeDesc: 'Atrai todos os inimigos para o ponto de destino.',
    ultTitle: 'Colapso Magnético',
    ultDesc: 'Esmaga toda a arena sob pressão eletromagnética.',
  },
  {
    id: 'drdoom',
    apiId: 222,
    name: 'Doutor Destino',
    universe: 'marvel',
    side: 'villain',
    colors: { primary: '#15803d', secondary: '#94a3b8', accent: '#4ade80', skin: '#cbd5e1' },
    cost: 50,
    hp: 170,
    dmg: 31,
    speed: 1.0,
    soundProfile: 'magic',
    tapTitle: 'Raio Arcano Verde',
    tapDesc: 'Energia mística verde + descarga elétrica em área.',
    swipeTitle: 'Escudo Místico',
    swipeDesc: 'Barreira arcana empurra e repele inimigos.',
    ultTitle: 'Juízo Final',
    ultDesc: 'Chuva de raios verdes desaba do céu.',
  },
  {
    id: 'loki',
    apiId: 414,
    name: 'Loki',
    universe: 'marvel',
    side: 'villain',
    colors: { primary: '#166534', secondary: '#eab308', accent: '#38bdf8', skin: '#f1c29b', hair: '#0f172a' },
    cost: 40,
    hp: 130,
    dmg: 27,
    speed: 1.2,
    soundProfile: 'magic',
    tapTitle: 'Cetro + Clone Explosivo',
    tapDesc: 'Rajada azul do Cetro gera clone ilusório explosivo.',
    swipeTitle: 'Teleporte de Adagas',
    swipeDesc: 'Corte rápido com adagas cintilantes em linha.',
    ultTitle: 'Exército de Ilusões',
    ultDesc: 'Vários clones de Loki detonam por toda a tela.',
  },
  {
    id: 'greengoblin',
    apiId: 299,
    name: 'Duende Verde',
    universe: 'marvel',
    side: 'villain',
    colors: { primary: '#16a34a', secondary: '#9333ea', accent: '#f97316', skin: '#4ade80' },
    cost: 35,
    hp: 135,
    dmg: 28,
    speed: 1.25,
    soundProfile: 'gadget',
    tapTitle: 'Bomba de Abóbora',
    tapDesc: 'Explosão incendiária de abóbora no alvo.',
    swipeTitle: 'Rasante de Planador',
    swipeDesc: 'Rastro flamejante do planador cruza a arena.',
    ultTitle: 'Chuva de Abóboras',
    ultDesc: 'Bombardeio total de bombas explosivas.',
  },

  // ===================== DC HEROES (7) =====================
  {
    id: 'superman',
    apiId: 644,
    name: 'Superman',
    universe: 'dc',
    side: 'hero',
    colors: { primary: '#1d4ed8', secondary: '#dc2626', accent: '#facc15', skin: '#f2c6a0', hair: '#0f172a' },
    cost: 60,
    hp: 230,
    dmg: 35,
    speed: 1.2,
    soundProfile: 'heavy',
    tapTitle: 'Visão de Calor',
    tapDesc: 'Laser vermelho intenso queimando o chão.',
    swipeTitle: 'Sopro Congelante',
    swipeDesc: 'Vento ártico congela e paralisa inimigos.',
    ultTitle: 'Impacto Orbital',
    ultDesc: 'Mergulho meteórico destrói ondas inteiras.',
  },
  {
    id: 'batman',
    apiId: 70,
    name: 'Batman',
    universe: 'dc',
    side: 'hero',
    colors: { primary: '#1e293b', secondary: '#facc15', accent: '#94a3b8', skin: '#f1c29b' },
    cost: 35,
    hp: 150,
    dmg: 25,
    speed: 1.2,
    soundProfile: 'gadget',
    tapTitle: 'Batarangues Triplos',
    tapDesc: '3 Batarangues ricocheteiam nos alvos próximos.',
    swipeTitle: 'Bomba de Fumaça',
    swipeDesc: 'Nuvem tática atordoa inimigos na área.',
    ultTitle: 'Chamado do Morcego',
    ultDesc: 'Enxame de morcegos e detonações táticas.',
  },
  {
    id: 'wonderwoman',
    apiId: 720,
    name: 'Mulher-Maravilha',
    universe: 'dc',
    side: 'hero',
    colors: { primary: '#dc2626', secondary: '#1d4ed8', accent: '#facc15', skin: '#f1c29b', hair: '#111827' },
    cost: 45,
    hp: 195,
    dmg: 30,
    speed: 1.18,
    soundProfile: 'slash',
    tapTitle: 'Laço da Verdade',
    tapDesc: 'Chicote dourado acerta e puxa alvos com brilho.',
    swipeTitle: 'Espada de Atena',
    swipeDesc: 'Corte divino dourado em arco largo.',
    ultTitle: 'Choque dos Braceletes',
    ultDesc: 'Onda dourada expansiva pulveriza inimigos.',
  },
  {
    id: 'flash',
    apiId: 263,
    name: 'Flash',
    universe: 'dc',
    side: 'hero',
    colors: { primary: '#dc2626', secondary: '#facc15', accent: '#fef08a', skin: '#f1c29b' },
    cost: 35,
    hp: 120,
    dmg: 24,
    speed: 1.55,
    soundProfile: 'lightning',
    tapTitle: 'Borrão Relâmpago',
    tapDesc: 'Raios amarelos velozes acertam em área.',
    swipeTitle: 'Tornado Elétrico',
    swipeDesc: 'Ciclone rubro-amarelo gira e joga inimigos.',
    ultTitle: 'Força de Aceleração',
    ultDesc: 'Congela todos os inimigos no tempo por 4s!',
  },
  {
    id: 'greenlantern',
    apiId: 306,
    name: 'Lanterna Verde',
    universe: 'dc',
    side: 'hero',
    colors: { primary: '#16a34a', secondary: '#0f172a', accent: '#4ade80', skin: '#f1c29b', hair: '#451a03' },
    cost: 45,
    hp: 165,
    dmg: 30,
    speed: 1.1,
    soundProfile: 'heavy',
    tapTitle: 'Construto Esmeralda',
    tapDesc: 'Martelo/bigorna verde esmaga o local tocado.',
    swipeTitle: 'Muro de Energia',
    swipeDesc: 'Barreira verde empurra toda a fila para trás.',
    ultTitle: 'Juramento da Tropa',
    ultDesc: 'Trem/caça esmeralda gigante atropela a arena.',
  },
  {
    id: 'aquaman',
    apiId: 38,
    name: 'Aquaman',
    universe: 'dc',
    side: 'hero',
    colors: { primary: '#f97316', secondary: '#15803d', accent: '#38bdf8', skin: '#f1c29b', hair: '#facc15' },
    cost: 40,
    hp: 175,
    dmg: 27,
    speed: 1.08,
    soundProfile: 'water',
    tapTitle: 'Gêiser Oceânico',
    tapDesc: 'Coluna de água explode sob o inimigo.',
    swipeTitle: 'Onda Gigante',
    swipeDesc: 'Tsunami varre e empurra toda a pista.',
    ultTitle: 'Sete Mares',
    ultDesc: 'Tubarão colossal emerge e devora a horda.',
  },
  {
    id: 'robin',
    apiId: 561,
    name: 'Robin',
    universe: 'dc',
    side: 'hero',
    colors: { primary: '#dc2626', secondary: '#16a34a', accent: '#facc15', skin: '#f1c29b', hair: '#0f172a' },
    cost: 25,
    hp: 115,
    dmg: 22,
    speed: 1.35,
    soundProfile: 'slash',
    tapTitle: 'Bastão + Birdarang',
    tapDesc: 'Golpe acrobático com disco explosivo.',
    swipeTitle: 'Salto Mortal',
    swipeDesc: 'Combo aéreo cortando toda a linha.',
    ultTitle: 'Combo dos Titãs',
    ultDesc: 'Série acrobática com explosões sincronizadas.',
  },

  // ===================== DC VILLAINS (6) =====================
  {
    id: 'joker',
    apiId: 370,
    name: 'Coringa',
    universe: 'dc',
    side: 'villain',
    colors: { primary: '#7e22ce', secondary: '#22c55e', accent: '#ef4444', skin: '#f8fafc', hair: '#22c55e' },
    cost: 35,
    hp: 130,
    dmg: 26,
    speed: 1.15,
    soundProfile: 'gadget',
    tapTitle: 'Cartas + Gás do Riso',
    tapDesc: 'Cartas cortantes com nuvem tóxica verde.',
    swipeTitle: 'Dentaduras Explosivas',
    swipeDesc: 'Fileira de dentaduras salta e explode.',
    ultTitle: 'Grande Final',
    ultDesc: 'Bomba gigante de palhaço explode em confete.',
  },
  {
    id: 'darkseid',
    apiId: 204,
    name: 'Darkseid',
    universe: 'dc',
    side: 'villain',
    colors: { primary: '#334155', secondary: '#1e3a8a', accent: '#ff1e38', skin: '#475569' },
    cost: 65,
    hp: 260,
    dmg: 40,
    speed: 0.85,
    soundProfile: 'laser',
    tapTitle: 'Raio Ômega 90°',
    tapDesc: 'Raio vermelho faz curva de 90° acertando o alvo.',
    swipeTitle: 'Onda de Apokolips',
    swipeDesc: 'Pressão gravitacional esmaga a linha.',
    ultTitle: 'Sanção Ômega',
    ultDesc: 'Múltiplos Raios Ômega perseguem todos os inimigos.',
  },
  {
    id: 'lexluthor',
    apiId: 405,
    name: 'Lex Luthor',
    universe: 'dc',
    side: 'villain',
    colors: { primary: '#16a34a', secondary: '#7e22ce', accent: '#86efac', skin: '#f1c29b' },
    cost: 50,
    hp: 185,
    dmg: 31,
    speed: 0.98,
    soundProfile: 'laser',
    tapTitle: 'Rajada de Kryptonita',
    tapDesc: 'Disparo verde radiativo enfraquece alvos.',
    swipeTitle: 'Campo Elétrico Verde',
    swipeDesc: 'Arco energético frita quem atravessa.',
    ultTitle: 'Satélite LexCorp',
    ultDesc: 'Canhão orbital dispara feixe colossal do céu.',
  },
  {
    id: 'harleyquinn',
    apiId: 309,
    name: 'Arlequina',
    universe: 'dc',
    side: 'villain',
    colors: { primary: '#e11d48', secondary: '#111827', accent: '#f472b6', skin: '#f8fafc', hair: '#fef08a' },
    cost: 30,
    hp: 135,
    dmg: 26,
    speed: 1.28,
    soundProfile: 'gadget',
    tapTitle: 'Marreta Gigante',
    tapDesc: 'Esmaga o alvo com explosão de estrelas e corações.',
    swipeTitle: 'Cambalhota Explosiva',
    swipeDesc: 'Acrobacia deixando bombas de impacto.',
    ultTitle: 'Show da Arlequina',
    ultDesc: 'Chuva caótica de marretas, estrelas e explosões.',
  },
  {
    id: 'blackadam',
    apiId: 95,
    name: 'Adão Negro',
    universe: 'dc',
    side: 'villain',
    colors: { primary: '#18181b', secondary: '#eab308', accent: '#fde047', skin: '#d6a47c', hair: '#09090b' },
    cost: 55,
    hp: 215,
    dmg: 35,
    speed: 1.22,
    soundProfile: 'lightning',
    tapTitle: 'Golpe Elétrico Dourado',
    tapDesc: 'Descarga dourada salta em cadeia nos inimigos.',
    swipeTitle: 'Avanço Supersônico',
    swipeDesc: 'Investida elétrica atravessa a fila.',
    ultTitle: 'SHAZAM!',
    ultDesc: 'Tempestade elétrica negra devasta a arena.',
  },
  {
    id: 'deathstroke',
    apiId: 213,
    name: 'Exterminador',
    universe: 'dc',
    side: 'villain',
    colors: { primary: '#ea580c', secondary: '#1e293b', accent: '#fb923c', skin: '#ea580c' },
    cost: 40,
    hp: 165,
    dmg: 32,
    speed: 1.2,
    soundProfile: 'slash',
    tapTitle: 'Rifle + Katana',
    tapDesc: 'Tiro preciso seguido de corte laranja veloz.',
    swipeTitle: 'Corte Zigue-Zague',
    swipeDesc: 'Múltiplos cortes rápidos cruzando a área.',
    ultTitle: 'Contrato Cumprido',
    ultDesc: 'Marca todos os alvos e executa corte letal.',
  },
];

export const CHARACTER_MAP: Record<string, CharacterDef> = Object.fromEntries(
  CHARACTERS.map((c) => [c.id, c]),
);

export function getScaledStats(char: CharacterDef, level: number) {
  const lv = Math.max(1, Math.min(10, level));
  return {
    hp: Math.round(char.hp * (1 + (lv - 1) * 0.18)),
    dmg: Math.round(char.dmg * (1 + (lv - 1) * 0.22)),
    speed: Number((char.speed * (1 + (lv - 1) * 0.03)).toFixed(2)),
    upgradeCost: lv >= 10 ? 0 : lv * 65,
  };
}

export interface GameModeMeta {
  id: GameModeId;
  title: string;
  shortTitle: string;
  subtitle: string;
  controls: string;
  accent: string;
  rewardHint: string;
  bossName: string;
}

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'multiverse' | 'insane';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  hpMult: number;
  speedMult: number;
  dmgMult: number;
  spawnMult: number;
  rewardMult: number;
  color: string;
  ultMult?: number; // quanto o especial carrega (1 = normal)
  mutators?: boolean; // sorteia um mutador por partida
}

export const DIFFICULTIES: DifficultyConfig[] = [
  {
    id: 'easy',
    label: 'Fácil',
    hpMult: 0.72,
    speedMult: 0.82,
    dmgMult: 0.7,
    spawnMult: 0.85,
    rewardMult: 0.8,
    color: '#22c55e',
  },
  {
    id: 'normal',
    label: 'Normal',
    hpMult: 1.0,
    speedMult: 1.0,
    dmgMult: 1.0,
    spawnMult: 1.0,
    rewardMult: 1.0,
    color: '#38bdf8',
  },
  {
    id: 'hard',
    label: 'Difícil',
    hpMult: 1.45,
    speedMult: 1.18,
    dmgMult: 1.35,
    spawnMult: 1.2,
    rewardMult: 1.5,
    color: '#f59e0b',
  },
  {
    id: 'multiverse',
    label: 'Multiverso',
    hpMult: 2.0,
    speedMult: 1.32,
    dmgMult: 1.7,
    spawnMult: 1.38,
    rewardMult: 2.0,
    color: '#ef4444',
  },
  {
    id: 'insane',
    label: 'Insano',
    hpMult: 2.6,
    speedMult: 1.45,
    dmgMult: 2.1,
    spawnMult: 1.6,
    rewardMult: 3.0,
    color: '#d946ef',
    ultMult: 0.8,
    mutators: true,
  },
];

export const DIFFICULTY_MAP: Record<DifficultyId, DifficultyConfig> = Object.fromEntries(
  DIFFICULTIES.map((d) => [d.id, d]),
) as Record<DifficultyId, DifficultyConfig>;

export interface ModeBossDef {
  charId: string;
  name: string;
  title: string;
  accent: string;
}

/** Chefe de cada modo arcade (o Resgate não tem chefe). */
export const MODE_BOSSES: Record<Exclude<GameModeId, 'rescue'>, ModeBossDef> = {
  tap_smash: {
    charId: 'thanos',
    name: 'THANOS',
    title: 'O Titã Louco',
    accent: '#a855f7',
  },
  tower_defense: {
    charId: 'drdoom',
    name: 'DOUTOR DESTINO',
    title: 'Monarca de Latvéria',
    accent: '#4ade80',
  },
  bullet_heaven: {
    charId: 'darkseid',
    name: 'DARKSEID',
    title: 'Tirano de Apokolips',
    accent: '#ff1e38',
  },
  battle_push: {
    charId: 'lexluthor',
    name: 'LEX LUTHOR',
    title: 'Armadura de Kryptonita',
    accent: '#22c55e',
  },
  slingshot: {
    charId: 'venom',
    name: 'VENOM ALFA',
    title: 'Simbionte Supremo',
    accent: '#ef4444',
  },
};

export const GAME_MODES: GameModeMeta[] = [
  {
    id: 'tap_smash',
    title: 'Arena Tap-Smash',
    shortTitle: 'Tap-Smash',
    subtitle: 'Toque ou deslize para golpes exclusivos + Ultimate',
    controls: 'Toque · Deslize · Ult',
    accent: '#ef4444',
    rewardHint: '+40~120',
    bossName: 'Chefe: Thanos',
  },
  {
    id: 'tower_defense',
    title: 'Tower Defense Ativo',
    shortTitle: 'Tower Defense',
    subtitle: 'Arraste heróis na grade 5×5 e toque para especial',
    controls: 'Arrastar · Toque Especial',
    accent: '#3b82f6',
    rewardHint: '+45~140',
    bossName: 'Chefe: Dr. Destino',
  },
  {
    id: 'bullet_heaven',
    title: 'Arena Bullet Heaven',
    shortTitle: 'Bullet Heaven',
    subtitle: 'Joystick 360°, colete XP e escolha 1 de 3 poderes',
    controls: 'Joystick Virtual · Ult',
    accent: '#22c55e',
    rewardHint: '+45~150',
    bossName: 'Chefe: Darkseid',
  },
  {
    id: 'battle_push',
    title: 'Batalha de Empurrão',
    shortTitle: 'Empurrão',
    subtitle: 'Invoque tropas na pista + mire ataque aéreo orbital',
    controls: 'Invocar · Mira Orbital',
    accent: '#f59e0b',
    rewardHint: '+50~140',
    bossName: 'Chefe: Lex Luthor',
  },
  {
    id: 'slingshot',
    title: 'Brawler Estilingue',
    shortTitle: 'Estilingue',
    subtitle: 'Puxe, mire e lance seu herói esmagando a horda',
    controls: 'Puxar · Soltar · Combo',
    accent: '#a855f7',
    rewardHint: '+40~130',
    bossName: 'Chefe: Venom Alfa',
  },
  {
    id: 'rescue',
    title: 'Resgate na Cidade',
    shortTitle: 'Resgate',
    subtitle: 'Toque nas pessoas caindo dos prédios para salvar',
    controls: 'Toque · Especial',
    accent: '#14b8a6',
    rewardHint: '+40~150',
    bossName: 'Sem vilões',
  },
];
