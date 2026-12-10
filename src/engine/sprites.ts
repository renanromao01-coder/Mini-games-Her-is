import { CHARACTERS, CHARACTER_MAP, CharacterDef } from '../data/characters';

type SpriteSource = HTMLImageElement | HTMLCanvasElement;

const customSpriteStatus = new Map<string, 'loading' | 'loaded' | 'missing'>();
const customSpriteImages = new Map<string, HTMLImageElement>();
const proceduralSprites = new Map<string, HTMLCanvasElement>();
const proceduralDataUrls = new Map<string, string>();
const enemySprites = new Map<string, HTMLCanvasElement>();

function createOffscreen16(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function buildChibiSprite(char: CharacterDef): HTMLCanvasElement {
  const [canvas, ctx] = createOffscreen16();
  const { primary, secondary, accent, skin, hair } = char.colors;
  const id = char.id;
  const outline = '#090d16';

  const hasCape = [
    'thor',
    'magneto',
    'drdoom',
    'loki',
    'superman',
    'batman',
    'robin',
    'blackadam',
  ].includes(id);

  // Back cape silhouette
  if (hasCape) {
    const capeColor =
      id === 'batman'
        ? '#0f172a'
        : id === 'robin'
          ? '#facc15'
          : id === 'drdoom'
            ? '#15803d'
            : id === 'loki'
              ? '#166534'
              : id === 'magneto'
                ? '#7e22ce'
                : id === 'blackadam'
                  ? '#18181b'
                  : '#dc2626';
    px(ctx, 2, 8, 12, 6, outline);
    px(ctx, 3, 8, 10, 5, capeColor);
  }

  const isBulky = id === 'hulk' || id === 'thanos' || id === 'venom' || id === 'darkseid' || id === 'lexluthor';

  // Outline body & head
  if (isBulky) {
    px(ctx, 3, 2, 10, 7, outline); // Big head outline
    px(ctx, 2, 8, 12, 6, outline); // Wide torso outline
    px(ctx, 3, 13, 4, 3, outline);
    px(ctx, 9, 13, 4, 3, outline);
  } else {
    px(ctx, 3, 2, 10, 7, outline); // Chibi head outline
    px(ctx, 4, 8, 8, 5, outline);  // Torso outline
    px(ctx, 3, 9, 2, 4, outline);  // Left arm
    px(ctx, 11, 9, 2, 4, outline); // Right arm
    px(ctx, 4, 13, 3, 3, outline); // Left leg
    px(ctx, 9, 13, 3, 3, outline); // Right leg
  }

  // Head fill
  const maskedFullHead = [
    'ironman',
    'spiderman',
    'venom',
    'greengoblin',
    'flash',
    'deathstroke',
    'drdoom',
  ].includes(id);

  const headFill = maskedFullHead ? primary : skin;
  px(ctx, 4, 3, 8, 5, headFill);

  // Torso & limbs fill
  if (isBulky) {
    px(ctx, 3, 9, 10, 4, primary);
    px(ctx, 4, 13, 2, 2, secondary);
    px(ctx, 10, 13, 2, 2, secondary);
  } else {
    px(ctx, 5, 9, 6, 4, primary);
    px(ctx, 4, 10, 1, 2, primary);
    px(ctx, 11, 10, 1, 2, primary);
    px(ctx, 5, 13, 2, 2, secondary);
    px(ctx, 9, 13, 2, 2, secondary);
  }

  // Belt / waist detail
  px(ctx, 5, 12, 6, 1, secondary);

  // Default chibi eyes
  px(ctx, 5, 5, 2, 2, '#090d16');
  px(ctx, 9, 5, 2, 2, '#090d16');
  px(ctx, 5, 5, 1, 1, '#ffffff');
  px(ctx, 9, 5, 1, 1, '#ffffff');

  // Hair for unmasked heroes
  if (hair) {
    px(ctx, 4, 2, 8, 2, hair);
    px(ctx, 4, 3, 1, 2, hair);
    px(ctx, 11, 3, 1, 2, hair);
  }

  // ==================== CHARACTER-SPECIFIC 16-BIT DETAILS ====================
  switch (id) {
    case 'ironman':
      px(ctx, 5, 4, 6, 4, '#f5b82e'); // Gold faceplate
      px(ctx, 5, 5, 2, 1, '#38f2ff'); // Glowing cyan eyes
      px(ctx, 9, 5, 2, 1, '#38f2ff');
      px(ctx, 7, 10, 2, 2, '#38f2ff'); // Arc reactor
      px(ctx, 5, 9, 6, 1, '#f5b82e');
      break;

    case 'capamerica':
      px(ctx, 4, 3, 8, 3, '#1d4ed8'); // Blue helmet
      px(ctx, 7, 3, 2, 1, '#f8fafc'); // 'A'
      px(ctx, 5, 11, 6, 1, '#dc2626'); // Red stripe
      px(ctx, 7, 10, 2, 1, '#f8fafc'); // White star
      // Iconic Vibranium Shield on right arm
      px(ctx, 11, 8, 5, 5, '#dc2626');
      px(ctx, 12, 9, 3, 3, '#f8fafc');
      px(ctx, 13, 10, 1, 1, '#1d4ed8');
      break;

    case 'thor':
      px(ctx, 3, 2, 1, 2, '#e2e8f0'); // Left wing
      px(ctx, 12, 2, 1, 2, '#e2e8f0'); // Right wing
      px(ctx, 4, 2, 8, 2, '#94a3b8'); // Silver helm
      px(ctx, 4, 4, 1, 4, '#fde047'); // Blonde hair sides
      px(ctx, 11, 4, 1, 4, '#fde047');
      px(ctx, 6, 10, 1, 1, '#e2e8f0'); // Chest discs
      px(ctx, 9, 10, 1, 1, '#e2e8f0');
      // Mjolnir
      px(ctx, 12, 7, 4, 3, '#94a3b8');
      px(ctx, 13, 10, 1, 3, '#78350f');
      break;

    case 'hulk':
      px(ctx, 4, 2, 8, 2, '#111827'); // Spiky black hair
      px(ctx, 5, 4, 6, 1, '#15803d'); // Heavy angry brow
      px(ctx, 3, 9, 10, 3, '#22c55e'); // Massive green chest
      px(ctx, 3, 12, 10, 2, '#7e22ce'); // Purple ripped shorts
      px(ctx, 2, 10, 2, 3, '#16a34a'); // Giant fists
      px(ctx, 12, 10, 2, 3, '#16a34a');
      break;

    case 'spiderman':
      px(ctx, 4, 3, 8, 5, '#e11d48');
      px(ctx, 5, 5, 2, 2, '#ffffff'); // Big white mask eyes
      px(ctx, 9, 5, 2, 2, '#ffffff');
      px(ctx, 4, 5, 1, 2, '#090d16');
      px(ctx, 11, 5, 1, 2, '#090d16');
      px(ctx, 5, 10, 1, 3, '#1d4ed8'); // Blue sides
      px(ctx, 10, 10, 1, 3, '#1d4ed8');
      px(ctx, 7, 10, 2, 1, '#090d16'); // Spider emblem
      break;

    case 'wolverine':
      // Pointed black cowl ears/fins!
      px(ctx, 2, 1, 2, 4, '#0f172a');
      px(ctx, 12, 1, 2, 4, '#0f172a');
      px(ctx, 4, 3, 8, 3, '#facc15');
      px(ctx, 4, 4, 3, 2, '#0f172a');
      px(ctx, 9, 4, 3, 2, '#0f172a');
      px(ctx, 5, 5, 2, 1, '#ffffff');
      px(ctx, 9, 5, 2, 1, '#ffffff');
      px(ctx, 5, 6, 6, 2, skin); // Jaw
      px(ctx, 5, 10, 6, 1, '#0f172a'); // Tiger stripes
      // 3 Adamantium claws!
      px(ctx, 12, 9, 4, 1, '#f8fafc');
      px(ctx, 12, 11, 4, 1, '#cbd5e1');
      px(ctx, 12, 13, 3, 1, '#f8fafc');
      break;

    case 'cyclops':
      px(ctx, 4, 3, 8, 3, '#1e3a8a'); // Hood
      px(ctx, 4, 2, 8, 2, '#78350f'); // Hair tuft on top
      px(ctx, 4, 5, 8, 2, '#facc15'); // Gold visor frame
      px(ctx, 5, 5, 6, 2, '#ff1e38'); // Glowing ruby visor!
      px(ctx, 6, 9, 4, 1, '#facc15'); // Chest X strap
      px(ctx, 7, 10, 2, 2, '#facc15');
      break;

    case 'thanos':
      px(ctx, 4, 2, 8, 2, '#eab308'); // Gold helmet
      px(ctx, 7, 2, 2, 3, '#eab308'); // Helm nose guard
      px(ctx, 5, 5, 2, 1, '#38bdf8'); // Glowing eyes
      px(ctx, 9, 5, 2, 1, '#38bdf8');
      px(ctx, 5, 7, 6, 1, '#6b21a8'); // Chin grooves
      px(ctx, 3, 9, 10, 4, '#1e3a8a'); // Titan armor
      px(ctx, 4, 9, 8, 2, '#eab308'); // Gold shoulder trim
      // Infinity Gauntlet on right hand!
      px(ctx, 12, 10, 3, 3, '#facc15');
      px(ctx, 12, 10, 1, 1, '#a855f7');
      px(ctx, 13, 10, 1, 1, '#3b82f6');
      px(ctx, 14, 10, 1, 1, '#ef4444');
      px(ctx, 13, 11, 1, 1, '#22c55e');
      break;

    case 'venom':
      px(ctx, 4, 3, 8, 5, '#090d16');
      // Jagged white symbiote eyes
      px(ctx, 4, 4, 3, 2, '#f8fafc');
      px(ctx, 9, 4, 3, 2, '#f8fafc');
      px(ctx, 5, 7, 6, 1, '#f8fafc'); // Teeth
      px(ctx, 7, 8, 2, 2, '#ef4444'); // Red tongue
      // White chest spider
      px(ctx, 5, 10, 6, 1, '#f8fafc');
      px(ctx, 7, 9, 2, 3, '#f8fafc');
      break;

    case 'magneto':
      px(ctx, 3, 2, 10, 4, '#b91c1c'); // Crimson helmet
      px(ctx, 3, 5, 2, 3, '#b91c1c'); // Cheek guards
      px(ctx, 11, 5, 2, 3, '#b91c1c');
      px(ctx, 5, 5, 2, 1, '#ffffff');
      px(ctx, 9, 5, 2, 1, '#ffffff');
      px(ctx, 5, 9, 6, 1, '#7e22ce'); // Purple collar
      break;

    case 'drdoom':
      px(ctx, 3, 2, 10, 6, '#15803d'); // Green hood
      px(ctx, 5, 4, 6, 4, '#cbd5e1'); // Iron mask
      px(ctx, 5, 5, 2, 1, '#4ade80'); // Glowing green eyes
      px(ctx, 9, 5, 2, 1, '#4ade80');
      px(ctx, 5, 9, 6, 4, '#64748b'); // Steel armor
      px(ctx, 5, 9, 6, 2, '#15803d'); // Green tunic
      break;

    case 'loki':
      // Iconic curved gold horns!
      px(ctx, 2, 0, 2, 3, '#eab308');
      px(ctx, 12, 0, 2, 3, '#eab308');
      px(ctx, 4, 2, 8, 2, '#eab308');
      px(ctx, 7, 9, 2, 3, '#eab308');
      // Glowing cyan scepter
      px(ctx, 13, 6, 2, 2, '#38bdf8');
      px(ctx, 13, 8, 1, 6, '#eab308');
      break;

    case 'greengoblin':
      px(ctx, 4, 1, 8, 3, '#9333ea'); // Purple goblin hood
      px(ctx, 11, 2, 3, 2, '#9333ea'); // Trailing hood tip
      px(ctx, 4, 4, 8, 4, '#4ade80'); // Green goblin face
      px(ctx, 5, 5, 2, 1, '#facc15'); // Yellow eyes
      px(ctx, 9, 5, 2, 1, '#facc15');
      // Pumpkin bomb!
      px(ctx, 12, 9, 3, 3, '#f97316');
      px(ctx, 13, 10, 1, 1, '#fef08a');
      break;

    case 'superman':
      px(ctx, 4, 2, 8, 2, '#0f172a');
      px(ctx, 7, 4, 1, 1, '#0f172a'); // Iconic S curl
      px(ctx, 6, 10, 4, 2, '#facc15'); // Yellow shield
      px(ctx, 7, 10, 2, 2, '#dc2626'); // Red S
      px(ctx, 5, 12, 6, 1, '#dc2626'); // Red trunks
      break;

    case 'batman':
      // Pointed bat ears!
      px(ctx, 4, 0, 2, 3, '#0f172a');
      px(ctx, 10, 0, 2, 3, '#0f172a');
      px(ctx, 4, 2, 8, 4, '#1e293b');
      px(ctx, 5, 5, 2, 1, '#f8fafc'); // White cowl eyes
      px(ctx, 9, 5, 2, 1, '#f8fafc');
      px(ctx, 5, 6, 6, 2, skin); // Jaw
      px(ctx, 5, 9, 6, 3, '#475569'); // Grey armor
      px(ctx, 6, 10, 4, 1, '#facc15'); // Bat emblem oval
      px(ctx, 7, 10, 2, 1, '#090d16');
      px(ctx, 5, 12, 6, 1, '#facc15'); // Utility belt
      break;

    case 'wonderwoman':
      px(ctx, 4, 2, 8, 2, '#111827');
      px(ctx, 4, 3, 8, 1, '#facc15'); // Gold tiara
      px(ctx, 7, 3, 2, 1, '#dc2626'); // Red star
      px(ctx, 5, 9, 6, 3, '#dc2626');
      px(ctx, 6, 9, 4, 1, '#facc15'); // Gold eagle trim
      px(ctx, 5, 12, 6, 2, '#1d4ed8'); // Blue skirt
      px(ctx, 12, 9, 3, 3, '#facc15'); // Golden Lasso loop
      px(ctx, 13, 10, 1, 1, '#090d16');
      break;

    case 'flash':
      px(ctx, 4, 3, 8, 5, '#dc2626');
      px(ctx, 3, 4, 1, 2, '#facc15'); // Golden ear wings!
      px(ctx, 12, 4, 1, 2, '#facc15');
      px(ctx, 5, 6, 6, 2, skin); // Chin
      px(ctx, 5, 5, 2, 1, '#ffffff');
      px(ctx, 9, 5, 2, 1, '#ffffff');
      px(ctx, 7, 10, 2, 2, '#f8fafc'); // White circle
      px(ctx, 7, 10, 1, 2, '#facc15'); // Bolt
      break;

    case 'greenlantern':
      px(ctx, 4, 4, 8, 2, '#16a34a'); // Green domino mask
      px(ctx, 5, 5, 2, 1, '#ffffff');
      px(ctx, 9, 5, 2, 1, '#ffffff');
      px(ctx, 5, 9, 6, 4, '#0f172a');
      px(ctx, 6, 9, 4, 3, '#16a34a');
      px(ctx, 7, 10, 2, 2, '#ffffff'); // Lantern emblem
      px(ctx, 12, 10, 2, 2, '#4ade80'); // Ring glow!
      break;

    case 'aquaman':
      px(ctx, 4, 2, 8, 2, '#facc15'); // Blonde hair
      px(ctx, 5, 9, 6, 3, '#f97316'); // Orange scales
      px(ctx, 5, 12, 6, 2, '#15803d'); // Green pants
      // Golden Trident
      px(ctx, 13, 3, 1, 11, '#facc15');
      px(ctx, 12, 3, 3, 2, '#facc15');
      break;

    case 'robin':
      px(ctx, 4, 2, 8, 2, '#0f172a');
      px(ctx, 4, 5, 8, 2, '#090d16'); // Domino mask
      px(ctx, 5, 5, 2, 1, '#ffffff');
      px(ctx, 9, 5, 2, 1, '#ffffff');
      px(ctx, 5, 9, 6, 3, '#dc2626'); // Red tunic
      px(ctx, 6, 10, 1, 1, '#facc15'); // R emblem
      px(ctx, 4, 10, 1, 2, '#16a34a'); // Green gloves
      px(ctx, 11, 10, 1, 2, '#16a34a');
      break;

    case 'joker':
      px(ctx, 4, 2, 8, 2, '#22c55e'); // Bright green hair
      px(ctx, 4, 4, 8, 4, '#f8fafc'); // Chalk white face
      px(ctx, 5, 5, 2, 1, '#090d16');
      px(ctx, 9, 5, 2, 1, '#090d16');
      px(ctx, 5, 7, 6, 1, '#ef4444'); // Wide red smile
      px(ctx, 5, 9, 6, 4, '#7e22ce'); // Purple suit
      px(ctx, 7, 10, 2, 2, '#22c55e'); // Green vest
      break;

    case 'darkseid':
      px(ctx, 3, 2, 10, 2, '#1e3a8a'); // Apokolips helm
      px(ctx, 4, 4, 8, 4, '#475569'); // Stony face
      px(ctx, 5, 5, 2, 1, '#ff1e38'); // Glowing red Omega eyes!
      px(ctx, 9, 5, 2, 1, '#ff1e38');
      px(ctx, 3, 9, 10, 4, '#1e3a8a');
      px(ctx, 6, 10, 4, 2, '#ef4444'); // Omega chest glow
      break;

    case 'lexluthor':
      px(ctx, 4, 3, 8, 5, skin); // Bald head
      px(ctx, 5, 5, 2, 1, '#090d16');
      px(ctx, 9, 5, 2, 1, '#090d16');
      px(ctx, 2, 8, 12, 5, '#16a34a'); // Heavy Warsuit
      px(ctx, 3, 9, 2, 2, '#7e22ce'); // Purple pauldrons
      px(ctx, 11, 9, 2, 2, '#7e22ce');
      px(ctx, 7, 10, 2, 2, '#86efac'); // Glowing Kryptonite core
      break;

    case 'harleyquinn':
      // Red & black pigtails!
      px(ctx, 2, 2, 2, 4, '#e11d48');
      px(ctx, 12, 2, 2, 4, '#111827');
      px(ctx, 4, 2, 8, 2, '#fef08a'); // Blonde top
      px(ctx, 4, 4, 8, 4, '#f8fafc'); // White face
      px(ctx, 5, 5, 2, 1, '#090d16');
      px(ctx, 9, 5, 2, 1, '#090d16');
      px(ctx, 5, 9, 3, 4, '#e11d48'); // Split suit
      px(ctx, 8, 9, 3, 4, '#111827');
      // Giant mallet
      px(ctx, 12, 5, 4, 4, '#b91c1c');
      px(ctx, 13, 9, 1, 5, '#d97706');
      break;

    case 'blackadam':
      px(ctx, 4, 2, 8, 2, '#09090b'); // Widow's peak hair
      px(ctx, 7, 4, 2, 1, '#09090b');
      px(ctx, 5, 9, 6, 4, '#18181b');
      px(ctx, 7, 9, 2, 3, '#fde047'); // Gold lightning bolt
      px(ctx, 5, 12, 6, 1, '#eab308');
      break;

    case 'deathstroke':
      // Split half-orange / half-black tactical mask!
      px(ctx, 4, 3, 4, 5, '#ea580c');
      px(ctx, 8, 3, 4, 5, '#111827');
      px(ctx, 5, 5, 2, 1, '#ffffff'); // One eye visible
      px(ctx, 5, 9, 6, 4, '#1e293b');
      px(ctx, 5, 9, 2, 3, '#ea580c');
      // Katana on back/hand
      px(ctx, 13, 4, 1, 9, '#e2e8f0');
      px(ctx, 12, 11, 3, 1, '#ea580c');
      break;
  }

  return canvas;
}

function buildEnemySprite(kind: 'drone' | 'parademon' | 'bot' | 'boss'): HTMLCanvasElement {
  const [canvas, ctx] = createOffscreen16();
  const o = '#090d16';

  if (kind === 'drone') {
    // Purple/Gold Chitauri-style drone
    px(ctx, 3, 2, 10, 11, o);
    px(ctx, 4, 3, 8, 4, '#6b21a8');
    px(ctx, 5, 5, 2, 1, '#fde047');
    px(ctx, 9, 5, 2, 1, '#fde047');
    px(ctx, 4, 8, 8, 4, '#475569');
    px(ctx, 6, 9, 4, 2, '#38bdf8');
    px(ctx, 5, 12, 2, 3, '#334155');
    px(ctx, 9, 12, 2, 3, '#334155');
  } else if (kind === 'parademon') {
    // Green/Orange winged Parademon
    px(ctx, 1, 5, 3, 5, '#f97316');
    px(ctx, 12, 5, 3, 5, '#f97316');
    px(ctx, 4, 2, 8, 11, o);
    px(ctx, 5, 3, 6, 4, '#15803d');
    px(ctx, 5, 5, 2, 1, '#ef4444');
    px(ctx, 9, 5, 2, 1, '#ef4444');
    px(ctx, 5, 8, 6, 4, '#eab308');
    px(ctx, 5, 12, 2, 3, '#15803d');
    px(ctx, 9, 12, 2, 3, '#15803d');
  } else if (kind === 'bot') {
    // Silver/Red Ultron-style sentry
    px(ctx, 3, 2, 10, 12, o);
    px(ctx, 4, 3, 8, 5, '#94a3b8');
    px(ctx, 5, 5, 2, 1, '#ff1e38');
    px(ctx, 9, 5, 2, 1, '#ff1e38');
    px(ctx, 6, 7, 4, 1, '#ff1e38');
    px(ctx, 4, 9, 8, 4, '#64748b');
    px(ctx, 7, 10, 2, 2, '#ff1e38');
  } else {
    // Heavy Multiverse Boss Mech
    px(ctx, 2, 1, 12, 14, o);
    px(ctx, 3, 2, 10, 5, '#991b1b');
    px(ctx, 4, 4, 3, 2, '#facc15');
    px(ctx, 9, 4, 3, 2, '#facc15');
    px(ctx, 3, 8, 10, 5, '#334155');
    px(ctx, 6, 9, 4, 3, '#ef4444');
    px(ctx, 4, 13, 3, 2, '#1e293b');
    px(ctx, 9, 13, 3, 2, '#1e293b');
  }

  return canvas;
}

export function getEnemySprite(kind: 'drone' | 'parademon' | 'bot' | 'boss'): HTMLCanvasElement {
  if (!enemySprites.has(kind)) {
    enemySprites.set(kind, buildEnemySprite(kind));
  }
  return enemySprites.get(kind)!;
}

export function preloadCustomSprites() {
  CHARACTERS.forEach((char) => {
    if (customSpriteStatus.has(char.id)) return;
    customSpriteStatus.set(char.id, 'loading');
    const img = new Image();
    img.onload = () => {
      // Ensure valid image dimensions (avoid HTML fallback pages)
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        customSpriteImages.set(char.id, img);
        customSpriteStatus.set(char.id, 'loaded');
      } else {
        customSpriteStatus.set(char.id, 'missing');
      }
    };
    img.onerror = () => {
      customSpriteStatus.set(char.id, 'missing');
    };
    img.src = `./assets/sprites/${char.id}.png`;
  });
}

export function getCharacterSprite(charId: string): SpriteSource {
  if (customSpriteStatus.get(charId) === 'loaded') {
    const custom = customSpriteImages.get(charId);
    if (custom) return custom;
  }
  if (!proceduralSprites.has(charId)) {
    const char = CHARACTER_MAP[charId] || CHARACTERS[0];
    proceduralSprites.set(charId, buildChibiSprite(char));
  }
  return proceduralSprites.get(charId)!;
}

export function getCharacterSpriteDataUrl(charId: string): string {
  if (customSpriteStatus.get(charId) === 'loaded') {
    return `./assets/sprites/${charId}.png`;
  }
  if (!proceduralDataUrls.has(charId)) {
    const canvas = getCharacterSprite(charId) as HTMLCanvasElement;
    proceduralDataUrls.set(charId, canvas.toDataURL('image/png'));
  }
  return proceduralDataUrls.get(charId)!;
}

export function drawCharacterSprite(
  ctx: CanvasRenderingContext2D,
  charId: string,
  x: number,
  y: number,
  size: number,
  flipX = false,
) {
  const sprite = getCharacterSprite(charId);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(y));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
  ctx.restore();
}
