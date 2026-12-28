import { CONFIG } from './config';
import { rayObstacle } from './obstacles';
import { makeRng, type Rng } from './rng';
import type { Player, PlayerInput, World } from './world';

type Point = { x: number; y: number };

const LEVELS = {
  facil: { error: 0.75, wait: 1.5, shots: 1 },
  normal: { error: 0.45, wait: 1, shots: 2 },
  dificil: { error: 0.2, wait: 0.55, shots: 3 },
};

/** Bot simples: se esconde, sai para um ponto com visão do alvo, atira algumas vezes e volta. */
export class Bot {
  private readonly rng: Rng;
  private phase: 'esconder' | 'esperar' | 'sair' | 'atirar' = 'esconder';
  private goal: Point | null = null;
  /** Tempo que resta na fase; evita ficar preso num caminho ruim. */
  private timer = 0;
  private shotsLeft = 0;

  constructor(private readonly id: number, seed: number, private readonly level: keyof typeof LEVELS = 'normal') {
    this.rng = makeRng(seed);
  }

  think(world: World, dt = 1 / CONFIG.tickRate): PlayerInput {
    const me = world.players[this.id];
    const level = LEVELS[this.level];
    const target = this.nearestEnemy(world, me);
    if (target === me || me.dead > 0) return { mx: 0, my: 0, firing: false, tap: false };
    this.timer -= dt;

    if (this.phase === 'esconder' || this.phase === 'sair') {
      if (!this.goal) {
        const visible = this.phase === 'sair';
        this.goal = this.pickPoint(world, me, target, visible);
        this.timer = 3;
      }
      const dist = Math.hypot(this.goal.x - me.x, this.goal.y - me.y);
      if (dist > 2 && this.timer > 0) return this.walk(world, me, this.goal);
      this.goal = null;
      if (this.phase === 'esconder') {
        this.phase = 'esperar';
        this.timer = (0.4 + this.rng() * 0.9) * level.wait;
      } else {
        this.phase = 'atirar';
        this.shotsLeft = level.shots + Math.floor(this.rng() * 3);
        this.timer = 0.15;
      }
    }

    if (this.phase === 'esperar' && this.timer <= 0) this.phase = 'sair';
    if (this.phase === 'atirar' && this.timer <= 0) {
      if (this.shotsLeft-- <= 0) {
        this.phase = 'esconder';
      } else {
        this.timer = 0.3 + this.rng() * 0.2;
        // A mira é a direção do movimento: um passinho na direção do alvo, com erro humano.
        const a = Math.atan2(target.y - me.y, target.x - me.x) + (this.rng() - 0.5) * level.error;
        return { mx: Math.cos(a) * 0.1, my: Math.sin(a) * 0.1, firing: false, tap: true };
      }
    }
    return { mx: 0, my: 0, firing: false, tap: false };
  }

  private nearestEnemy(world: World, me: Player): Player {
    let best = me;
    let min = Infinity;
    for (const p of world.players) {
      const d = Math.hypot(p.x - me.x, p.y - me.y);
      if (p !== me && p.dead === 0 && d < min) {
        min = d;
        best = p;
      }
    }
    return best;
  }

  /** Sorteia pontos livres da tela e fica com o mais perto que tenha (ou não) visão do alvo. */
  private pickPoint(world: World, me: Player, target: Player, visible: boolean): Point {
    const s = world.arena.screens[this.id];
    const r = CONFIG.player.radius + 1;
    let best: Point = { x: me.x, y: me.y };
    let min = Infinity;
    for (let i = 0; i < 40; i++) {
      const p = { x: s.x + r + this.rng() * (s.w - 2 * r), y: s.y + r + this.rng() * (s.h - 2 * r) };
      if (world.obstacles.some((o) => o.screen === this.id && rayObstacle(o, p.x, p.y, 1, 0, r) === 0)) continue;
      if (world.hasLineOfSight({ id: this.id, ...p }, target) !== visible) continue;
      // Um pouco de acaso, para não repetir sempre o mesmo esconderijo.
      const d = Math.hypot(p.x - me.x, p.y - me.y) + this.rng() * 30;
      if (d < min) {
        min = d;
        best = p;
      }
    }
    return best;
  }

  /** Anda para o objetivo escolhendo, entre 16 direções, a livre que mais aponta para ele. */
  private walk(world: World, me: Player, goal: Point): PlayerInput {
    const want = Math.atan2(goal.y - me.y, goal.x - me.x);
    const look = Math.min(10, Math.hypot(goal.x - me.x, goal.y - me.y));
    for (let i = 0; i < 16; i++) {
      const a = want + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 8);
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const blocked = world.obstacles.some(
        (o) => o.screen === this.id && rayObstacle(o, me.x, me.y, dx, dy, CONFIG.player.radius - 0.2) < look,
      );
      if (!blocked) return { mx: dx, my: dy, firing: false, tap: false };
    }
    return { mx: Math.cos(want), my: Math.sin(want), firing: false, tap: false };
  }
}
