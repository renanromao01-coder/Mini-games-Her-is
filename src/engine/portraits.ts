import { CHARACTERS, CharacterDef } from '../data/characters';

const PORTRAIT_CACHE_KEY = 'mvdc_akabab_portraits_v1';

interface PortraitCache {
  [id: string]: string;
}

let memoryCache: PortraitCache = {};
const inflight = new Map<string, Promise<string | null>>();

function loadCacheFromStorage(): PortraitCache {
  if (Object.keys(memoryCache).length > 0) return memoryCache;
  try {
    const raw = localStorage.getItem(PORTRAIT_CACHE_KEY);
    if (raw) {
      memoryCache = JSON.parse(raw) as PortraitCache;
    }
  } catch {
    memoryCache = {};
  }
  return memoryCache;
}

function saveCacheToStorage() {
  try {
    localStorage.setItem(PORTRAIT_CACHE_KEY, JSON.stringify(memoryCache));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedPortrait(charId: string): string | null {
  const cache = loadCacheFromStorage();
  return cache[charId] ?? null;
}

export async function fetchCharacterPortrait(char: CharacterDef): Promise<string | null> {
  const cache = loadCacheFromStorage();
  if (cache[char.id]) {
    return cache[char.id];
  }

  const existing = inflight.get(char.id);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const url = `https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/id/${char.apiId}.json`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      const imgUrl: string | undefined = data?.images?.sm || data?.images?.md || data?.images?.xs;
      if (imgUrl) {
        memoryCache[char.id] = imgUrl;
        saveCacheToStorage();
        return imgUrl;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflight.delete(char.id);
    }
  })();

  inflight.set(char.id, promise);
  return promise;
}

export function prefetchAllPortraits(onUpdate?: (id: string, url: string) => void) {
  loadCacheFromStorage();
  // Stagger lightly to keep startup smooth
  CHARACTERS.forEach((char, idx) => {
    if (memoryCache[char.id]) return;
    window.setTimeout(() => {
      fetchCharacterPortrait(char).then((url) => {
        if (url && onUpdate) onUpdate(char.id, url);
      });
    }, idx * 55);
  });
}
