/** Esculpe os atletas do vôlei e grava `client/src/volei/corpos.json`. Rodar com `npm run atletas` ao mudar `formas.ts`. */
import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { LOOKS, sculpt } from '../client/src/volei/formas';

const TARGET: Record<string, number> = { skin: 9000, shirt: 2400, cloth: 5200, hair: 2600 };

await MeshoptSimplifier.ready;
const chunks: Uint8Array[] = [];
const push = (a: Int16Array | Int8Array | Uint8Array | Uint16Array) => {
  const b = new Uint8Array(Math.ceil(a.byteLength / 4) * 4);
  b.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  chunks.push(b);
};
const counts = LOOKS.map((look) => sculpt(look).map(({ kind, geometry: g }) => {
  const position = Float32Array.from(g.attributes.position.array);
  const n = position.length / 3;
  const extra = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    extra.set(Array.from(g.attributes.normal.array.slice(i * 3, i * 3 + 3)), i * 6);
    extra.set(Array.from(g.attributes.color.array.slice(i * 3, i * 3 + 3)), i * 6 + 3);
  }
  const full = Uint32Array.from(g.index!.array);
  const [index] = MeshoptSimplifier.simplifyWithAttributes(full, position, 3, extra, 6, [0.35, 0.35, 0.35, 1, 1, 1], null, TARGET[kind] * 3, 0.05, ['ErrorAbsolute']);
  const [remap, used] = MeshoptSimplifier.compactMesh(index);
  const pick = (name: string, size: number, out: Int16Array | Int8Array | Uint8Array, scale: number) => {
    const from = g.attributes[name];
    for (let i = 0; i < n; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < from.itemSize; k++) out[remap[i] * size + k] = Math.round(Math.max(name === 'color' ? 0 : -Infinity, from.array[i * from.itemSize + k]) * scale);
    push(out);
  };
  pick('position', 3, new Int16Array(used * 3), 10000);
  pick('normal', 4, new Int8Array(used * 4), 127);
  pick('color', 4, new Uint8Array(used * 4).fill(255), 255);
  pick('skinIndex', 4, new Uint8Array(used * 4), 1);
  pick('skinWeight', 4, new Uint8Array(used * 4), 255);
  push(Uint16Array.from(index));
  console.log(look.name, kind, full.length / 3, '->', index.length / 3, 'triângulos,', used, 'pontos');
  return [kind, used, index.length];
}));
const data = Buffer.concat(chunks).toString('base64');
writeFileSync(new URL('../client/src/volei/corpos.json', import.meta.url), JSON.stringify({ counts, data }));
console.log((data.length / 1e6).toFixed(2), 'MB');
