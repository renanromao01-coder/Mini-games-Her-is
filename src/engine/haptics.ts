// Vibração do celular para os modos arcade (o App liga/desliga conforme a opção do hub).
let enabled = true;
let last = 0;

export function setHaptics(on: boolean) {
  enabled = on;
}

/** Vibra (no máximo a cada 80 ms, para não virar zumbido contínuo). */
export function buzz(pattern: number | number[]) {
  if (!enabled) return;
  const now = performance.now();
  if (now - last < 80) return;
  last = now;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // sem vibração neste aparelho
  }
}
