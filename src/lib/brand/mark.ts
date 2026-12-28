/**
 * Lawstack mark: an L that carries a balance beam and two pans.
 *
 * Geometry is taken from the vector export of the Canva brand kit
 * ("Lawstack_Final") on its native 116 x 92 unit grid. The React logo and every
 * generated icon read from here; run `npm run brand:assets` after changing it.
 */
export const BRAND_COLORS = {
  navy: "#132b56",
  blue: "#1d5fcc",
  lightBlue: "#6fa3f5",
  paper: "#faf9f6",
  stone: "#f1efe9",
  white: "#ffffff",
} as const;

export const MARK_WIDTH = 116;
export const MARK_HEIGHT = 92;

export const MARK_BARS = [
  { x: 50, y: 0, width: 16, height: 92, rx: 2 },
  { x: 50, y: 76, width: 60, height: 16, rx: 2 },
  { x: 6, y: 12, width: 104, height: 8, rx: 2 },
] as const;

export const MARK_STRINGS = "M6 52 18 20 30 52M86 52 98 20 110 52";
export const MARK_STRING_WIDTH = 3;

export const MARK_LEFT_PAN = { x: 0, y: 50, width: 36, height: 11, rx: 5.5 } as const;
export const MARK_RIGHT_PAN = { x: 80, y: 50, width: 36, height: 11, rx: 5.5 } as const;

type Rect = { x: number; y: number; width: number; height: number; rx: number };

function rect({ x, y, width, height, rx }: Rect, fill: string): string {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}" fill="${fill}"/>`;
}

function markShapes(body: string, leftPan: string): string {
  return [
    ...MARK_BARS.map((bar) => rect(bar, body)),
    `<path d="${MARK_STRINGS}" fill="none" stroke="${body}" stroke-width="${MARK_STRING_WIDTH}" stroke-linecap="round" stroke-linejoin="round"/>`,
    rect(MARK_LEFT_PAN, leftPan),
    rect(MARK_RIGHT_PAN, body),
  ].join("");
}

export function markSvg(body: string, leftPan: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARK_WIDTH} ${MARK_HEIGHT}">${markShapes(body, leftPan)}</svg>`;
}

/**
 * Navy icon with the dark-ground mark centred on it.
 *
 * `markRatio` is mark width over icon width: the kit uses 0.7808 on the rounded
 * tile and 0.5891 on the full-bleed app icon, which leaves room for OS masks.
 */
export function iconSvg({
  markRatio,
  cornerRatio,
}: {
  markRatio: number;
  cornerRatio: number;
}): string {
  const size = 512;
  const scale = (size * markRatio) / MARK_WIDTH;
  const x = (size - MARK_WIDTH * scale) / 2;
  const y = (size - MARK_HEIGHT * scale) / 2;
  const round = (value: number) => Number(value.toFixed(4));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">` +
    `<rect width="${size}" height="${size}" rx="${round(size * cornerRatio)}" fill="${BRAND_COLORS.navy}"/>` +
    `<g transform="translate(${round(x)} ${round(y)}) scale(${round(scale)})">` +
    `${markShapes(BRAND_COLORS.white, BRAND_COLORS.lightBlue)}</g></svg>`
  );
}

export const ICON_TILE = { markRatio: 0.7808, cornerRatio: 0.2 } as const;
export const ICON_FULL_BLEED = { markRatio: 0.5891, cornerRatio: 0 } as const;
