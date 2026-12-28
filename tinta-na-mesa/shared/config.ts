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

  /** Modo Eliminação. `mercy` é o respiro depois de cada acerto, para ninguém cair de uma rajada só. */
  match: { hp: 3, respawnSec: 2, safeSec: 1, mercy: 0.3 },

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
  control: {
    /** Até aqui é toque; daqui a `walkPx` só vira a mira; depois anda. */
    dragPx: 9,
    walkPx: 20,
    fullSpeedPx: 46,
    /** Além disto a bolinha acompanha o dedo. */
    followPx: 54,
    holdMs: 200,
    minSpeed: 0.35,
  },

  /** Só aparência: nada aqui muda a simulação. */
  visual: {
    /**
     * Níveis de qualidade: limite do devicePixelRatio, pontos de textura do piso por unidade de
     * mundo, atualizações do brilho molhado por segundo, máximo de manchas molhadas por tela,
     * fração das partículas, teto delas por tela e lado do quadro do personagem 3D em pontos.
     */
    quality: {
      alto: { maxDpr: 2, floorTexels: 6, wetHz: 3, maxWet: 140, particles: 1, maxParticles: 600, characterPx: 176 },
      medio: { maxDpr: 1.5, floorTexels: 4, wetHz: 2, maxWet: 80, particles: 0.6, maxParticles: 320, characterPx: 128 },
      baixo: { maxDpr: 1, floorTexels: 3, wetHz: 1.5, maxWet: 45, particles: 0.3, maxParticles: 160, characterPx: 96 },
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
      crackChance: 0.5,
    },

    /** Volume 2.5D dos obstáculos e espessura da tinta. Intensidades: 0 = plano, 1 = padrão. */
    relief: { enabled: true, obstacles: 1, paint: 1 },

    /** Brilho especular por material, de 0 (fosco) a 1 (espelhado). O concreto não recebe brilho. */
    gloss: {
      enabled: true,
      paint: 0.8,
      wood: 0.15,
      metal: 0.55,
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
          key: [1.02, 0.985, 0.92], shadow: [58, 52, 104], highlight: [255, 240, 208], lamps: false,
        },
        meioDia: {
          name: 'Meio-dia', azimuthDeg: -115, shadowLength: 0.45, shadowAlpha: 0.34,
          key: [1.02, 1.02, 1.0], shadow: [52, 60, 88], highlight: [255, 255, 250], lamps: false,
        },
        noite: {
          name: 'Noite', azimuthDeg: -62, shadowLength: 0.8, shadowAlpha: 0.5,
          key: [0.34, 0.38, 0.45], shadow: [6, 8, 30], highlight: [226, 238, 255], lamps: true,
        },
      },
    },

    /**
     * Partículas: quantidades por acontecimento (na qualidade alta) e vidas em segundos. Os
     * respingos que formam a mancha não entram na conta: voam sempre, em qualquer qualidade.
     */
    particles: {
      enabled: true,
      muzzle: { count: 8, life: 0.22 },
      impact: { count: 14, life: 0.38, flight: 0.2 },
      trail: { everyUnits: 6, life: 0.34 },
      dust: { everyUnits: 6, skid: 5, life: 0.5 },
      elimination: { count: 64, life: 0.75 },
      respawn: { count: 28, life: 0.5 },
      bonus: { count: 22, life: 0.5 },
    },

    /** Feixes de luz com poeira e clarão da pistola. Intensidades de 0 a 1. */
    beams: {
      enabled: true,
      /** Sol entrando de lado; no preset com `lamps`, viram cones de refletor. */
      sun: 0.13,
      lamp: 0.3,
      spacing: 74,
      motes: 0.55,
      muzzleFlash: 0.55,
      flashSec: 0.09,
    },

    /** Personagem 3D pré-renderizado; desligado ou sem WebGL, usa o desenho 2D. */
    character3d: { enabled: true },

    /** Comprimento da linha de mira, em unidades. */
    aimLength: 58,
    /** Aviso na borda: distância em que o tiro começa a avisar e tamanho do clarão. */
    incoming: { reach: 60, size: 9 },

    /** Sensação de velocidade. */
    motion: {
      enabled: true,
      streakLength: 17,
      ghost: 0.26,
      ghostSec: 0.2,
      blurSec: 0.28,
    },

    /** Correção de cor final, por preset de luz. O HUD fica de fora. */
    grade: {
      enabled: true,
      /**
       * Tons dos jogadores, na ordem de COLORS. Amarelo mais claro e verde mais escuro que os
       * originais: para daltônicos os dois só se separam pela luminosidade (tests/palette.test.ts).
       */
      playerColors: ['#f5188a', '#00a9d6', '#f7cf22', '#4ca200'],
      presets: {
        fimDeTarde: { contrast: 1.07, saturation: 1.1, temperature: 0.05, vignette: 0.1 },
        meioDia: { contrast: 1.06, saturation: 1.08, temperature: 0, vignette: 0.08 },
        noite: { contrast: 1.1, saturation: 1.08, temperature: -0.1, vignette: 0.16 },
      },
      /** A vinheta segue a borda da arena, não a de cada tela, para não emoldurar o celular. */
      vignetteReach: 26,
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
