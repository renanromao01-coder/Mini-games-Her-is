import { CONFIG, type QualityLevel } from '../../../shared/config';

/** O que cada tela usa para desenhar; trocar não afeta a simulação. */
export interface VisualSettings {
  quality: QualityLevel;
  /** Piso procedural; desligado, usa o antigo. */
  floor: boolean;
}

const ORDER: QualityLevel[] = ['alto', 'medio', 'baixo'];

/** Mede o fps em janelas e baixa a qualidade quando ele cai. Só desce, para não ficar oscilando. */
export class QualityGovernor {
  private time = 0;
  private frames = 0;
  /** Quadros ignorados depois de uma troca, que por si só custa um tranco. */
  private skip = 0;

  reset() {
    this.time = this.frames = 0;
    this.skip = 20;
  }

  /** Recebe a duração de cada quadro; devolve o fps médio quando a janela fecha. */
  sample(seconds: number): number | null {
    // Pausa da aba não é queda de fps.
    if (seconds > 0.5) this.reset();
    if (this.skip > 0) {
      this.skip--;
      return null;
    }
    this.time += seconds;
    this.frames++;
    if (this.time < CONFIG.visual.autoQuality.windowSec) return null;
    const fps = this.frames / this.time;
    this.time = this.frames = 0;
    return fps;
  }

  lower(level: QualityLevel, fps: number): QualityLevel {
    if (fps >= CONFIG.visual.autoQuality.minFps) return level;
    return ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(level) + 1)];
  }
}
