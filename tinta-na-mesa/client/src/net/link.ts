/**
 * Quem mais está com a página aberta agora. Na página do Claude é a sala que ela oferece; no
 * desenvolvimento, as abas do mesmo navegador conversam entre si (com `?atraso=` em ms, para testar).
 */
export interface Peer { id: string; data: Readonly<Record<string, unknown>> }
export interface Link {
  /** Nome deste aparelho na sala; vazio até a sala responder. */
  readonly me: string;
  /** Todos, este incluído. */
  peers(): readonly Peer[];
  /** Muda o que os outros veem deste aparelho; null apaga o campo. */
  share(patch: Record<string, unknown>): void;
  online(): boolean;
}

interface RoomPeer { peer: string; sameTab: boolean; kind: string; presence: Readonly<Record<string, unknown>> }
interface Room {
  presence(patch: Record<string, unknown>): Promise<void>;
  peers(): readonly RoomPeer[];
  onPeers(f: () => void, fail?: (e: { code: string }) => void): () => void;
  connected(): boolean;
}
declare global {
  interface Window { claude?: { use(name: string): Promise<unknown> } }
}

function fromRoom(room: Room): Link {
  let dead = false;
  let seen: readonly RoomPeer[] = [];
  let list: Peer[] = [];
  room.onPeers(() => {}, () => { dead = true; });
  return {
    get me() { return room.peers().find((p) => p.sameTab)?.peer ?? ''; },
    peers() {
      const now = room.peers();
      if (now !== seen) {
        seen = now;
        list = now.filter((p) => p.kind === 'viewer').map((p) => ({ id: p.peer, data: p.presence }));
      }
      return list;
    },
    share: (patch) => { room.presence(patch).catch((e) => console.warn('sala', e?.code ?? e)); },
    online: () => !dead && room.connected(),
  };
}

function fromTabs(): Link {
  const delay = Number(new URLSearchParams(location.search).get('atraso') ?? 40);
  const channel = new BroadcastChannel('tinta-na-mesa');
  const me = Math.random().toString(36).slice(2, 10);
  const mine: Record<string, unknown> = {};
  const others = new Map<string, { data: Record<string, unknown>; at: number }>();
  let dirty = true;
  let last = 0;
  channel.onmessage = ({ data }) => setTimeout(() => {
    if (data.bye) others.delete(data.id); else others.set(data.id, { data: data.data, at: performance.now() });
  }, delay * (0.7 + Math.random() * 0.6));
  setInterval(() => {
    const now = performance.now();
    if (!dirty && now - last < 500) return;
    dirty = false;
    last = now;
    channel.postMessage({ id: me, data: JSON.parse(JSON.stringify(mine)) });
    for (const [id, o] of others) if (now - o.at > 3000) others.delete(id);
  }, 33);
  addEventListener('pagehide', () => channel.postMessage({ id: me, bye: true }));
  return {
    me,
    peers: () => [{ id: me, data: mine }, ...[...others].map(([id, o]) => ({ id, data: o.data }))],
    share(patch) {
      for (const [k, v] of Object.entries(patch)) if (v === null) delete mine[k]; else mine[k] = v;
      dirty = true;
    },
    online: () => true,
  };
}

let link: Promise<Link | null> | undefined;
/** null quando este lugar não liga aparelhos (site comum, visitante sem conta). */
export function connect(): Promise<Link | null> {
  link ??= (async () => {
    if (window.claude) {
      const room = (await window.claude.use('room').catch(() => null)) as Room | null;
      return room && fromRoom(room);
    }
    return import.meta.env.DEV ? fromTabs() : null;
  })();
  return link;
}
