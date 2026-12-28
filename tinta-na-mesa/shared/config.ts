/**
 * Todos os números de gameplay ficam aqui, para cliente e servidor usarem os mesmos.
 * Distâncias em unidades de mundo (uma tela tem 160x90) e tempos em segundos,
 * a não ser quando o nome diz outra coisa.
 */
export const CONFIG = {
  tickRate: 60,

  screen: { long: 160, short: 90 },
  gap: { max: 12, default: 4 },

  player: { radius: 5, speed: 52 },

  shot: {
    radius: 1.5,
    speed: 150,
    range: 260,
    /** Intervalo mínimo entre tiros, no toque e no tiro contínuo. */
    cooldown: 0.2,
  },

  aimAssist: {
    /** Abertura total do cone, em graus (metade para cada lado da mira). */
    coneDeg: 25,
    /** Correção máxima aplicada ao tiro, em graus. */
    maxCorrectionDeg: 10,
  },

  splat: { radiusImpact: 6.5, radiusFloor: 8, radiusPlayer: 7 },

  obstacles: {
    perScreen: 5,
    crate: 15,
    barrierLong: 30,
    barrierThick: 7,
    barrelRadius: 6,
    /** Espaço livre até a borda, entre obstáculos e em volta do nascimento. Cabe um personagem. */
    clearance: 12,
    /** Fração máxima de cada lado da tela que os obstáculos podem tapar. */
    maxCoverage: 0.75,
  },

  /** Gesto da bolinha, em pixels de tela e milissegundos. */
  control: { dragPx: 12, fullSpeedPx: 44, holdMs: 250, minSpeed: 0.25 },

  /** Só aparência: nada aqui muda a simulação. */
  visual: {
    /**
     * Níveis de qualidade: limite do devicePixelRatio, pontos de textura do piso por unidade de
     * mundo, atualizações do brilho molhado por segundo e máximo de manchas molhadas por tela.
     */
    quality: {
      alto: { maxDpr: 2, floorTexels: 6, wetHz: 8, maxWet: 140 },
      medio: { maxDpr: 1.5, floorTexels: 4, wetHz: 5, maxWet: 80 },
      baixo: { maxDpr: 1, floorTexels: 3, wetHz: 3, maxWet: 45 },
    },
    /** Média de fps, em `windowSec` segundos, abaixo da qual a qualidade desce um nível. */
    autoQuality: { minFps: 50, windowSec: 2 },

    /** Piso de concreto procedural. As intensidades vão de 0 (sem) para cima; 1 é o padrão. */
    floor: {
      enabled: true,
      /** Multiplica o ruído inteiro (manchas de tom e granulado). */
      noise: 1,
      tone: 1,
      grain: 1,
      joints: 1,
      cracks: 1,
      /** Lado de cada placa, em unidades de mundo. */
      slabSize: 66,
      /** Fração das placas que têm rachadura. */
      crackChance: 0.3,
    },

    /** Volume 2.5D dos obstáculos e espessura da tinta. Intensidades: 0 = plano, 1 = padrão. */
    relief: { enabled: true, obstacles: 1, paint: 1 },

    /** Brilho especular por material, de 0 (fosco) a 1 (espelhado). O concreto não recebe brilho. */
    gloss: {
      enabled: true,
      paint: 1,
      wood: 0.35,
      metal: 0.9,
      helmet: 0.85,
      /** A tinta fica espelhada por `wetSec` e termina de secar em `drySec` segundos. */
      wetSec: 3,
      drySec: 20,
    },

    /** Oclusão de ambiente: escurecimento de contato. */
    occlusion: {
      enabled: true,
      contact: 0.42,
      around: 0.16,
      character: 0.4,
      walls: 0.34,
      /** Até onde a sombra das paredes entra na tela, em unidades. */
      wallReach: 9,
    },

    /**
     * Ambiente de luz único da partida. `azimuthDeg` aponta para onde a luz ESTÁ (0 = direita,
     * -90 = alto da mesa). `key` multiplica as cores; `shadow` é o preenchimento frio das sombras.
     */
    light: {
      enabled: true,
      preset: 'fimDeTarde',
      /** Quanto da luz pinta a tinta dos jogadores: baixo, para as quatro cores não se confundirem. */
      paintTint: 0.35,
      presets: {
        fimDeTarde: {
          name: 'Fim de tarde', azimuthDeg: -148, shadowLength: 1.1, shadowAlpha: 0.36,
          key: [1.03, 0.97, 0.875], shadow: [58, 52, 104], highlight: [255, 240, 208],
        },
        meioDia: {
          name: 'Meio-dia', azimuthDeg: -115, shadowLength: 0.45, shadowAlpha: 0.34,
          key: [1.02, 1.02, 1.0], shadow: [52, 60, 88], highlight: [255, 255, 250],
        },
        noite: {
          name: 'Noite', azimuthDeg: -62, shadowLength: 0.8, shadowAlpha: 0.5,
          key: [0.44, 0.5, 0.7], shadow: [6, 8, 30], highlight: [226, 238, 255],
        },
      },
    },
  },
} as const;

export type LightPreset = keyof typeof CONFIG.visual.light.presets;
export type QualityLevel = keyof typeof CONFIG.visual.quality;

export const COLORS = [
  { id: 'magenta', name: 'Magenta', hex: '#ff1f8f' },
  { id: 'ciano', name: 'Ciano', hex: '#00bfe6' },
  { id: 'amarelo', name: 'Amarelo', hex: '#ffc400' },
  { id: 'verde', name: 'Verde-limão', hex: '#86dc00' },
] as const;
