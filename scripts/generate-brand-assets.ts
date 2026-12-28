import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import sharp from "sharp";
import {
  BRAND_COLORS,
  ICON_FULL_BLEED,
  ICON_TILE,
  iconSvg,
  markSvg,
} from "../src/lib/brand/mark";

/**
 * At 16px the beam, strings and pans scale to under one pixel and blur, so this
 * frame redraws the same parts on whole pixels.
 */
const FAVICON_16_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">` +
  `<rect width="16" height="16" rx="3" fill="${BRAND_COLORS.navy}"/>` +
  `<path d="M7 2h2v9h5v2H7zM2 4h12v1H2zM11 8h4v2h-4z" fill="${BRAND_COLORS.white}"/>` +
  `<path d="M3.5 5 2 8M3.5 5 5 8M12.5 5 11 8M12.5 5 14 8" stroke="${BRAND_COLORS.white}" stroke-width=".6" opacity=".8"/>` +
  `<path d="M1 8h4v2H1z" fill="${BRAND_COLORS.lightBlue}"/></svg>`;

const tile = iconSvg(ICON_TILE);
const fullBleed = iconSvg(ICON_FULL_BLEED);
const lightGroundMark = markSvg(BRAND_COLORS.navy, BRAND_COLORS.blue);
const darkGroundMark = markSvg(BRAND_COLORS.white, BRAND_COLORS.lightBlue);

function write(path: string, data: string | Buffer) {
  const outPath = resolve(process.cwd(), path);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, data);
  console.log(`Generated ${path}`);
}

function png(svg: string, size: number): Promise<Buffer> {
  return sharp(Buffer.from(svg), { density: 288 })
    .resize(size, size, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** ICO container holding PNG frames, which every current browser reads. */
function ico(frames: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6 + frames.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  let offset = header.length;
  frames.forEach(({ size, data }, index) => {
    const entry = 6 + index * 16;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...frames.map((frame) => frame.data)]);
}

async function main() {
  write("src/app/apple-icon.png", await png(fullBleed, 180));
  write(
    "src/app/favicon.ico",
    ico(
      await Promise.all(
        [16, 32, 48].map(async (size) => ({
          size,
          data: await png(size === 16 ? FAVICON_16_SVG : tile, size),
        })),
      ),
    ),
  );

  write("public/brand/lawstack-icon-192.png", await png(tile, 192));
  write("public/brand/lawstack-icon-512.png", await png(tile, 512));
  write("public/brand/lawstack-icon-maskable-512.png", await png(fullBleed, 512));

  write("public/brand/lawstack-mark.png", await png(tile, 128));
  write("public/brand/lawstack-mark-light.png", await png(lightGroundMark, 256));
  write("public/brand/lawstack-mark-light.svg", `${lightGroundMark}\n`);
  write("public/brand/lawstack-mark-dark.svg", `${darkGroundMark}\n`);
}

void main();
