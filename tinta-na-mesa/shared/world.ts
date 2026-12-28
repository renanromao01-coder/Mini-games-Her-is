import { CONFIG } from './config';
import { angleDiff, clamp, rayCircle } from './geometry';
import { crossingFrom, exitOf, type Arena } from './layout';
import { generateObstacles, pushOut, rayObstacle, spawnPoint, type Obstacle } from './obstacles';
import { makeRng, type Rng } from './rng';

/** Tudo o que um jogador envia: nunca posição nem acerto. */
export interface PlayerInput {
  /** Vetor de movimento, de comprimento 0 a 1. */
  mx: number;
  my: number;
  /** Tiro contínuo. */
  firing: boolean;
  /** Tiro único pedido desde o último passo. */
  tap: boolean;
  /** Mira separada do movimento (segundo dedo). */
  ax?: number;
  ay?: number;
  /** Atira no rival visível mais próximo, sem precisar mirar. */
  auto?: boolean;
}

export interface MatchRules {
  /** Eliminações para vencer. */
  goal: number;
}

export const IDLE: PlayerInput = { mx: 0, my: 0, firing: false, tap: false };

export interface Player {
  /** Índice do jogador, da cor e da tela dele. */
  id: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  angle: number;
  cooldown: number;
  tapQueued: boolean;
  hitsGiven: number;
  hitsTaken: number;
  hp: number;
  /** Tempo até voltar; 0 é em jogo. */
  dead: number;
  /** Tempo sem levar dano. */
  safe: number;
  kills: number;
  /** Tempo que ainda olha para onde atirou, mesmo andando para outro lado. */
  aiming: number;
}

export interface Shot {
  id: number;
  owner: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  dx: number;
  dy: number;
  /** Tela em que está; durante a moldura, a tela em que vai entrar. */
  screen: number;
  /** Quanto falta voar na moldura (0 = dentro de uma tela). */
  gapLeft: number;
  travelled: number;
}

export interface Splat {
  x: number;
  y: number;
  radius: number;
  /** Direção do tiro, para os respingos seguirem o impacto. */
  angle: number;
  color: number;
  seed: number;
  /** Obstáculo atingido, que fica tingido também por cima. */
  obstacle?: number;
}

export type WorldEvent =
  | { type: 'shot'; owner: number }
  | { type: 'splat'; splat: Splat }
  | { type: 'hit'; target: number; by: number; seed: number }
  | { type: 'out'; target: number; by: number; x: number; y: number; seed: number }
  | { type: 'back'; player: number; x: number; y: number; seed: number }
  | { type: 'end'; winner: number };

const RAD = Math.PI / 180;

export class World {
  readonly obstacles: Obstacle[];
  readonly players: Player[];
  shots: Shot[] = [];
  winner: number | null = null;
  private events: WorldEvent[] = [];
  private nextShot = 1;
  private readonly rng: Rng;

  /** Sem `rules`, os acertos só contam: é o simulador livre. */
  constructor(readonly arena: Arena, seed: number, readonly rules?: MatchRules) {
    this.rng = makeRng(seed ^ 0x5bd1e995);
    this.obstacles = generateObstacles(arena, seed);
    const n = arena.screens.length;
    const mid = { x: 0, y: 0 };
    for (const s of arena.screens) {
      mid.x += spawnPoint(s).x / n;
      mid.y += spawnPoint(s).y / n;
    }
    this.players = arena.screens.map((s, id) => {
      const p = spawnPoint(s);
      return {
        id, ...p, prevX: p.x, prevY: p.y,
        angle: Math.atan2(mid.y - p.y, mid.x - p.x),
        cooldown: 0, tapQueued: false, hitsGiven: 0, hitsTaken: 0,
        hp: CONFIG.match.hp, dead: 0, safe: 0, kills: 0, aiming: 0,
      };
    });
  }

  /** Avança um passo fixo e devolve o que aconteceu nele. */
  step(inputs: readonly PlayerInput[], dt = 1 / CONFIG.tickRate): WorldEvent[] {
    this.events = [];
    this.players.forEach((p, i) => this.stepPlayer(p, inputs[i] ?? IDLE, dt));
    this.shots = this.shots.filter((s) => this.stepShot(s, CONFIG.shot.speed * dt));
    return this.events;
  }

  private stepPlayer(p: Player, input: PlayerInput, dt: number) {
    p.prevX = p.x;
    p.prevY = p.y;
    p.safe = Math.max(0, p.safe - dt);
    p.aiming = Math.max(0, p.aiming - dt);
    if (p.dead > 0) {
      p.dead -= dt;
      if (p.dead <= 0 && this.winner === null) this.comeBack(p);
      else p.dead = Math.max(p.dead, 1e-6);
      return;
    }
    if (this.winner !== null) return;
    const len = Math.hypot(input.mx, input.my);
    if (len > 0.001) {
      const speed = (CONFIG.player.speed * Math.min(1, len)) / len;
      if (p.aiming === 0) p.angle = Math.atan2(input.my, input.mx);
      p.x += input.mx * speed * dt;
      p.y += input.my * speed * dt;
      const r = CONFIG.player.radius;
      const s = this.arena.screens[p.id];
      for (const o of this.obstacles) if (o.screen === p.id) pushOut(o, p, r);
      p.x = clamp(p.x, s.x + r, s.x + s.w - r);
      p.y = clamp(p.y, s.y + r, s.y + s.h - r);
    }

    if (input.ax || input.ay) {
      p.angle = Math.atan2(input.ay ?? 0, input.ax ?? 0);
      p.aiming = 0.3;
    }

    p.cooldown = Math.max(0, p.cooldown - dt);
    // Um toque dado durante o intervalo sai assim que puder, em vez de se perder.
    if (input.tap) p.tapQueued = true;
    if ((input.firing || p.tapQueued) && p.cooldown === 0) {
      p.tapQueued = false;
      p.cooldown = CONFIG.shot.cooldown;
      const target = input.auto && !input.ax && !input.ay ? this.autoTarget(p) : null;
      if (target) {
        p.angle = Math.atan2(target.y - p.y, target.x - p.x);
        p.aiming = 0.35;
      }
      this.shoot(p);
    }
  }

  /** Rival em jogo mais próximo com linha de tiro livre. */
  autoTarget(p: Player): Player | null {
    let best: Player | null = null;
    let min = Infinity;
    for (const e of this.players) {
      if (e === p || e.dead > 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < min && this.hasLineOfSight(p, e)) [min, best] = [d, e];
    }
    return best;
  }

  /** Volta num ponto livre da própria tela, de preferência fora da mira dos outros. */
  private comeBack(p: Player) {
    const s = this.arena.screens[p.id];
    const r = CONFIG.player.radius + 1;
    let spot = spawnPoint(s);
    for (let i = 0; i < 30; i++) {
      const at = { x: s.x + r + this.rng() * (s.w - 2 * r), y: s.y + r + this.rng() * (s.h - 2 * r) };
      if (this.obstacles.some((o) => o.screen === p.id && rayObstacle(o, at.x, at.y, 1, 0, r) === 0)) continue;
      spot = at;
      if (!this.players.some((e) => e !== p && e.dead === 0 && this.hasLineOfSight(e, at))) break;
    }
    Object.assign(p, { ...spot, prevX: spot.x, prevY: spot.y, dead: 0, hp: CONFIG.match.hp, safe: CONFIG.match.safeSec, tapQueued: false });
    this.events.push({ type: 'back', player: p.id, x: p.x, y: p.y, seed: this.newSeed() });
  }

  private damage(target: Player, by: number) {
    if (!this.rules || this.winner !== null) return;
    target.safe = CONFIG.match.mercy;
    if (--target.hp > 0) return;
    target.dead = CONFIG.match.respawnSec;
    const killer = this.players[by];
    killer.kills++;
    this.events.push({ type: 'out', target: target.id, by, x: target.x, y: target.y, seed: this.newSeed() });
    if (killer.kills < this.rules.goal) return;
    this.winner = by;
    this.events.push({ type: 'end', winner: by });
  }

  private shoot(p: Player) {
    const a = this.assistedAngle(p);
    // Sai do centro do personagem: assim funciona mesmo colado na borda ou num obstáculo.
    this.shots.push({
      id: this.nextShot++, owner: p.id, x: p.x, y: p.y, prevX: p.x, prevY: p.y,
      dx: Math.cos(a), dy: Math.sin(a), screen: p.id, gapLeft: 0, travelled: 0,
    });
    this.events.push({ type: 'shot', owner: p.id });
  }

  /** Direção do tiro com a mira assistida leve. */
  assistedAngle(p: Player): number {
    const { coneDeg, maxCorrectionDeg } = CONFIG.aimAssist;
    let best = (coneDeg / 2) * RAD;
    let fix = 0;
    for (const e of this.players) {
      if (e === p || e.dead > 0) continue;
      const diff = angleDiff(p.angle, Math.atan2(e.y - p.y, e.x - p.x));
      if (Math.abs(diff) <= best && this.hasLineOfSight(p, e)) {
        best = Math.abs(diff);
        fix = diff;
      }
    }
    return p.angle + clamp(fix, -maxCorrectionDeg * RAD, maxCorrectionDeg * RAD);
  }

  /** Um tiro de `from` chegaria a `to` sem bater em obstáculo ou parede? */
  hasLineOfSight(from: { id: number; x: number; y: number }, to: { x: number; y: number }): boolean {
    let left = Math.hypot(to.x - from.x, to.y - from.y);
    if (left === 0) return true;
    if (left > CONFIG.shot.range) return false;
    const dx = (to.x - from.x) / left;
    const dy = (to.y - from.y) / left;
    let { x, y, id: screen } = from;
    for (;;) {
      const exit = exitOf(this.arena.screens[screen], x, y, dx, dy);
      if (this.obstacleAhead(screen, x, y, dx, dy).dist < Math.min(left, exit.dist)) return false;
      if (left <= exit.dist) return true;
      x += dx * exit.dist;
      y += dy * exit.dist;
      const next = crossingFrom(this.arena, screen, exit.side, x, y, dx, dy);
      if (!next) return false;
      x += dx * next.dist;
      y += dy * next.dist;
      left -= exit.dist + next.dist;
      screen = next.screen;
    }
  }

  private obstacleAhead(screen: number, x: number, y: number, dx: number, dy: number) {
    let dist = Infinity;
    let obstacle: Obstacle | undefined;
    for (const o of this.obstacles) {
      if (o.screen !== screen) continue;
      const d = rayObstacle(o, x, y, dx, dy, CONFIG.shot.radius);
      if (d < dist) {
        dist = d;
        obstacle = o;
      }
    }
    return { dist, obstacle };
  }

  /** Move o tiro; devolve false quando ele acaba. */
  private stepShot(s: Shot, distance: number): boolean {
    s.prevX = s.x;
    s.prevY = s.y;
    let left = distance;
    const move = (d: number) => {
      s.x += s.dx * d;
      s.y += s.dy * d;
      left -= d;
    };

    while (left > 1e-9) {
      if (s.gapLeft > 0) {
        // Na moldura não há colisão, e ela não gasta alcance: calibrar não muda o equilíbrio.
        const d = Math.min(left, s.gapLeft);
        move(d);
        s.gapLeft = s.gapLeft - d < 1e-9 ? 0 : s.gapLeft - d;
        continue;
      }

      const rangeLeft = CONFIG.shot.range - s.travelled;
      const reach = Math.min(left, rangeLeft);
      const exit = exitOf(this.arena.screens[s.screen], s.x, s.y, s.dx, s.dy);
      const { dist: obstacleDist, obstacle } = this.obstacleAhead(s.screen, s.x, s.y, s.dx, s.dy);
      // Só o dono da tela pode estar nela.
      const target = this.players[s.screen];
      const targetDist = s.screen === s.owner || target.dead > 0 ? Infinity : rayCircle(
        s.x, s.y, s.dx, s.dy, target.x, target.y, CONFIG.player.radius + CONFIG.shot.radius,
      );

      const hit = Math.min(obstacleDist, targetDist);
      if (hit <= Math.min(reach, exit.dist)) {
        move(hit);
        if (targetDist <= obstacleDist) {
          if (target.safe === 0) {
            target.hitsTaken++;
            this.players[s.owner].hitsGiven++;
            this.events.push({ type: 'hit', target: target.id, by: s.owner, seed: this.newSeed() });
            this.damage(target, s.owner);
          }
          this.splat(s, CONFIG.splat.radiusPlayer);
        } else {
          this.splat(s, CONFIG.splat.radiusImpact, obstacle!.id);
        }
        return false;
      }
      if (exit.dist <= reach) {
        move(exit.dist);
        s.travelled += exit.dist;
        const next = crossingFrom(this.arena, s.screen, exit.side, s.x, s.y, s.dx, s.dy);
        if (!next) {
          this.splat(s, CONFIG.splat.radiusImpact);
          return false;
        }
        s.screen = next.screen;
        s.gapLeft = next.dist;
        continue;
      }
      move(reach);
      s.travelled += reach;
      if (reach === rangeLeft) {
        this.splat(s, CONFIG.splat.radiusFloor);
        return false;
      }
    }
    return true;
  }

  private newSeed() {
    return Math.floor(this.rng() * 4294967296);
  }

  private splat(s: Shot, radius: number, obstacle?: number) {
    this.events.push({
      type: 'splat',
      splat: {
        x: s.x, y: s.y, radius, angle: Math.atan2(s.dy, s.dx),
        color: s.owner, seed: this.newSeed(), obstacle,
      },
    });
  }
}
