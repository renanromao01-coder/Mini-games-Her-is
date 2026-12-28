import { CONFIG, type LightPreset, type QualityLevel } from '../../../shared/config';

/** Técnicas visuais que podem ser desligadas uma a uma, com o nome mostrado no simulador. */
export const TECHNIQUES = {
  piso: { name: 'Piso contínuo', enabled: CONFIG.visual.floor.enabled },
  relevo: { name: 'Relevo', enabled: CONFIG.visual.relief.enabled },
  brilho: { name: 'Brilho e secagem', enabled: CONFIG.visual.gloss.enabled },
  oclusao: { name: 'Oclusão', enabled: CONFIG.visual.occlusion.enabled },
  luz: { name: 'Luz global', enabled: CONFIG.visual.light.enabled },
  modelo: { name: 'Personagem 3D', enabled: CONFIG.visual.character3d.enabled },
  particulas: { name: 'Partículas', enabled: CONFIG.visual.particles.enabled },
  feixes: { name: 'Feixes de luz', enabled: CONFIG.visual.beams.enabled },
  movimento: { name: 'Velocidade', enabled: CONFIG.visual.motion.enabled },
  cor: { name: 'Correção de cor', enabled: CONFIG.visual.grade.enabled },
} as const;

export type Technique = keyof typeof TECHNIQUES;

/** O que cada tela usa para desenhar; trocar não afeta a simulação. */
export interface VisualSettings {
  quality: QualityLevel;
  preset: LightPreset;
  on: Record<Technique, boolean>;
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
