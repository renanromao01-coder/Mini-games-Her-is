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
} as const;

export const COLORS = [
  { id: 'magenta', name: 'Magenta', hex: '#ff1f8f' },
  { id: 'ciano', name: 'Ciano', hex: '#00bfe6' },
  { id: 'amarelo', name: 'Amarelo', hex: '#ffc400' },
  { id: 'verde', name: 'Verde-limão', hex: '#86dc00' },
] as const;
