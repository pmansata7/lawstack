import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { BRAND_COLORS, markSvg } from "../src/lib/brand/mark.ts";
import { BRAND_TOKENS } from "../src/lib/email/layout.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));

describe("brand kit", () => {
  it("uses the kit palette in the app theme and emails", () => {
    const css = read("src/app/globals.css").toString();
    const token = (name) =>
      css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`))?.[1];

    assert.equal(token("navy-950"), BRAND_COLORS.navy);
    assert.equal(token("brand-600"), BRAND_COLORS.blue);
    assert.equal(token("brand-400"), BRAND_COLORS.lightBlue);
    assert.equal(token("paper"), BRAND_COLORS.paper);
    assert.equal(token("surface"), BRAND_COLORS.stone);

    assert.equal(BRAND_TOKENS.navy950, BRAND_COLORS.navy);
    assert.equal(BRAND_TOKENS.brand600, BRAND_COLORS.blue);
    assert.equal(BRAND_TOKENS.paper, BRAND_COLORS.paper);
    assert.equal(BRAND_TOKENS.surface, BRAND_COLORS.stone);
  });

  it("keeps the generated marks in sync with the geometry", () => {
    assert.equal(
      read("public/brand/lawstack-mark-light.svg").toString().trim(),
      markSvg(BRAND_COLORS.navy, BRAND_COLORS.blue),
    );
    assert.equal(
      read("public/brand/lawstack-mark-dark.svg").toString().trim(),
      markSvg(BRAND_COLORS.white, BRAND_COLORS.lightBlue),
    );
  });

  it("ships 16, 32 and 48px favicon frames", () => {
    const ico = read("src/app/favicon.ico");
    const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) =>
      ico.readUInt8(6 + i * 16),
    );
    assert.deepEqual(sizes, [16, 32, 48]);
  });
});
