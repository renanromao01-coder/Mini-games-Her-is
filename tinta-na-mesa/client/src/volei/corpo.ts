import * as THREE from 'three';

/**
 * Corpo contínuo a partir de formas simples (cápsulas e elipsoides presas aos ossos). As formas se fundem
 * como argila, a superfície vira uma malha e cada ponto acompanha os ossos mais próximos. É o que deixa
 * ombro, joelho e cintura dobrarem sem emendas.
 */
type V3 = [number, number, number];
export interface Shape {
  bone: number;
  /** Cápsula de a até b (raios ra, rb) ou elipsoide de centro a e raios r. */
  a: V3; b?: V3; ra?: number; rb?: number; r?: V3;
  /** Achata a cápsula: escala em x e z. */
  flat?: [number, number];
  /** Cava em vez de somar. */
  cut?: boolean;
}
export interface Part {
  shapes: Shape[];
  /** Tamanho do grão da malha, em metros, e quanto as formas se fundem. */
  grain: number;
  blend: number;
  color: (local: V3, normal: V3, bone: number) => THREE.Color;
  /** Corte: positivo fica de fora. Recebe o ponto nas coordenadas do osso `trimBone`. */
  trim?: (p: V3) => number;
  trimBone?: number;
}

const capsule = (p: V3, s: Shape): number => {
  const [fx, fz] = s.flat ?? [1, 1];
  const [ax, ay, az] = s.a;
  const b = s.b!;
  const px = (p[0] - ax) / fx, py = p[1] - ay, pz = (p[2] - az) / fz;
  const bx = (b[0] - ax) / fx, by = b[1] - ay, bz = (b[2] - az) / fz;
  const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1)));
  return (Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (s.ra! + (s.rb! - s.ra!) * h)) * Math.min(fx, fz, 1);
};
const ellipsoid = (p: V3, s: Shape): number => {
  const [rx, ry, rz] = s.r!;
  const x = p[0] - s.a[0], y = p[1] - s.a[1], z = p[2] - s.a[2];
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  if (k0 < 1e-4) return -Math.min(rx, ry, rz);
  return (k0 * (k0 - 1)) / Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
};

export class BodyMesher {
  private readonly inverse: THREE.Matrix4[];

  /** `bones` na pose em que o corpo é esculpido. */
  constructor(private readonly bones: THREE.Bone[]) {
    this.inverse = bones.map((b) => b.matrixWorld.clone().invert());
  }

  private local(bone: number, x: number, y: number, z: number): V3 {
    const e = this.inverse[bone].elements;
    return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
  }

  field(part: Part, x: number, y: number, z: number): number {
    let d = 1;
    let cut = -1;
    let last = -1;
    let p: V3 = [0, 0, 0];
    const k = part.blend;
    for (const s of part.shapes) {
      if (s.bone !== last) p = this.local((last = s.bone), x, y, z);
      const v = s.r ? ellipsoid(p, s) : capsule(p, s);
      if (s.cut) { cut = Math.max(cut, -v); continue; }
      const h = Math.max(0, k - Math.abs(d - v)) / k;
      d = Math.min(d, v) - h * h * k * 0.25;
    }
    if (cut > -1) {
      const kc = 0.012;
      const h = Math.max(0, kc - Math.abs(d - cut)) / kc;
      d = Math.max(d, cut) + h * h * kc * 0.25;
    }
    if (part.trim) {
      // Borda arredondada: um corte vivo sairia serrilhado.
      const t = part.trim(this.local(part.trimBone!, x, y, z));
      const kt = part.grain * 1.1;
      const h = Math.max(0, kt - Math.abs(d - t)) / kt;
      d = Math.max(d, t) + h * h * kt * 0.25;
    }
    return d;
  }

  build(part: Part, shade: Part[] = []): THREE.BufferGeometry {
    const g = part.grain;
    const lo: V3 = [9, 9, 9];
    const hi: V3 = [-9, -9, -9];
    const v = new THREE.Vector3();
    for (const s of part.shapes) {
      if (s.cut) continue;
      const r = s.r ? Math.max(...s.r) : Math.max(s.ra!, s.rb!) * Math.max(...(s.flat ?? [1]), 1);
      for (const c of [s.a, s.b ?? s.a]) {
        v.set(...c).applyMatrix4(this.bones[s.bone].matrixWorld);
        [v.x, v.y, v.z].forEach((n, i) => { lo[i] = Math.min(lo[i], n - r); hi[i] = Math.max(hi[i], n + r); });
      }
    }
    const [ox, oy, oz] = lo.map((n) => n - g * 2.5);
    const [nx, ny, nz] = hi.map((n, i) => Math.ceil((n - lo[i]) / g) + 6);
    const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    const f = new Float32Array(nx * ny * nz).fill(1);
    // Blocos longe da superfície nem são calculados.
    const B = 4;
    const reach = Math.sqrt(3) * B * g * 0.5 + g * 1.8;
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const c = this.field(part, ox + (i + B / 2) * g, oy + (j + B / 2) * g, oz + (k + B / 2) * g);
      const near = Math.abs(c) < reach * 1.9;
      for (let kk = k; kk < Math.min(nz, k + B); kk++) for (let jj = j; jj < Math.min(ny, j + B); jj++) for (let ii = i; ii < Math.min(nx, i + B); ii++) {
        f[at(ii, jj, kk)] = near ? this.field(part, ox + ii * g, oy + jj * g, oz + kk * g) : c;
      }
    }
    const position: number[] = [];
    const id = new Int32Array(f.length).fill(-1);
    const index: number[] = [];
    const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const o = at(i, j, k);
      let inside = 0;
      for (const c of corner) if (f[o + c] < 0) inside++;
      if (inside === 0 || inside === 8) continue;
      let [sx, sy, sz, n] = [0, 0, 0, 0];
      for (const [a, b] of edges) {
        const [va, vb] = [f[o + corner[a]], f[o + corner[b]]];
        if (va < 0 === vb < 0) continue;
        const t = va / (va - vb);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t;
        sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
        sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
        n++;
      }
      id[o] = position.length / 3;
      position.push(ox + (i + sx / n) * g, oy + (j + sy / n) * g, oz + (k + sz / n) * g);
    }
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d);
    };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = at(i, j, k);
      const s = f[o] < 0;
      if (s !== f[o + 1] < 0) quad(id[o], id[o - nx], id[o - nx - nx * ny], id[o - nx * ny], s === false);
      if (s !== f[o + nx] < 0) quad(id[o], id[o - nx * ny], id[o - nx * ny - 1], id[o - 1], s === false);
      if (s !== f[o + nx * ny] < 0) quad(id[o], id[o - 1], id[o - 1 - nx], id[o - nx], s === false);
    }

    const n = position.length / 3;
    const normal = new Float32Array(n * 3);
    const color = new Float32Array(n * 3);
    const skinIndex = new Uint16Array(n * 4);
    const skinWeight = new Float32Array(n * 4);
    const used = [...new Set(part.shapes.filter((s) => !s.cut).map((s) => s.bone))];
    const e = g * 0.6;
    for (let i = 0; i < n; i++) {
      let [x, y, z] = position.slice(i * 3, i * 3 + 3);
      let d = this.field(part, x, y, z);
      let gx = this.field(part, x + e, y, z) - this.field(part, x - e, y, z);
      let gy = this.field(part, x, y + e, z) - this.field(part, x, y - e, z);
      let gz = this.field(part, x, y, z + e) - this.field(part, x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1;
      gx /= l; gy /= l; gz /= l;
      // Puxa o ponto para cima da superfície: tira o serrilhado da malha.
      for (let pass = 0; pass < 2; pass++) {
        x -= gx * d; y -= gy * d; z -= gz * d;
        d = this.field(part, x, y, z);
      }
      position[i * 3] = x; position[i * 3 + 1] = y; position[i * 3 + 2] = z;
      normal.set([gx, gy, gz], i * 3);

      const near = used.map((b) => {
        const p = this.local(b, x, y, z);
        return { b, d: Math.min(...part.shapes.filter((s) => s.bone === b && !s.cut).map((s) => (s.r ? ellipsoid(p, s) : capsule(p, s)))) };
      }).sort((p, q) => p.d - q.d);
      const main = this.bones[near[0].b];
      const linked = near.filter(({ b }) => this.bones[b] === main || this.bones[b].parent === main || main.parent === this.bones[b]).slice(0, 4);
      const w = linked.map((q) => Math.exp((near[0].d - q.d) / 0.016));
      const sum = w.reduce((p, q) => p + q, 0);
      linked.forEach((q, c) => { skinIndex[i * 4 + c] = q.b; skinWeight[i * 4 + c] = w[c] / sum; });

      const c = part.color(this.local(near[0].b, x, y, z), [gx, gy, gz], near[0].b);
      // Sombra de contato: dobras, axila e barra da roupa ficam mais escuras.
      let dark = 0;
      for (const step of [0.02, 0.055]) {
        const open = Math.min(...[part, ...shade].map((q) => this.field(q, x + gx * step, y + gy * step, z + gz * step)));
        dark += Math.max(0, 1 - Math.max(0, open) / step) * 0.3;
      }
      color.set([c.r * (1 - dark), c.g * (1 - dark), c.b * (1 - dark)], i * 3);
    }
    // Toda face virada para fora.
    const [p0, p1, p2, q] = [0, 1, 2, 3].map(() => new THREE.Vector3());
    for (let t = 0; t < index.length; t += 3) {
      p0.fromArray(position, index[t] * 3);
      p1.fromArray(position, index[t + 1] * 3).sub(p0);
      p2.fromArray(position, index[t + 2] * 3).sub(p0);
      if (p1.cross(p2).dot(q.fromArray(normal, index[t] * 3)) < 0) [index[t + 1], index[t + 2]] = [index[t + 2], index[t + 1]];
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(index);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
    return geo;
  }
}
