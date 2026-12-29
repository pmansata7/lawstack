import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, it } from "node:test";

describe("Landing page & global bundle performance invariants", () => {
  it("Hero, Navbar, Label, and Table are Server Components (no 'use client')", () => {
    for (const relPath of [
      "../src/components/landing/hero.tsx",
      "../src/components/landing/navbar.tsx",
      "../src/components/ui/label.tsx",
      "../src/components/ui/table.tsx",
    ]) {
      const content = readFileSync(new URL(relPath, import.meta.url), "utf8");
      assert.doesNotMatch(
        content,
        /^\s*["']use client["']/,
        `${relPath} should remain a Server Component`,
      );
    }
  });

  it("Landing page imports Server Component sections directly without next/dynamic", () => {
    const page = readFileSync(
      new URL("../src/app/page.tsx", import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(page, /next\/dynamic/);
  });

  it("Explainer videos use preload='none' and optimized WebP poster", () => {
    const video = readFileSync(
      new URL("../src/components/landing/explainer-video.tsx", import.meta.url),
      "utf8",
    );
    assert.match(video, /preload="none"/);
    assert.doesNotMatch(video, /preload="metadata"/);

    const webpPath = new URL(
      "../public/marketing/explainer-videos/poster-overview.webp",
      import.meta.url,
    );
    assert.equal(existsSync(webpPath), true);
    assert.ok(statSync(webpPath).size < 100_000, "WebP poster should be < 100 KB");
  });

  it("Geist_Mono is not globally preloaded and Sonner skips next-themes and landing page", () => {
    const layout = readFileSync(
      new URL("../src/app/layout.tsx", import.meta.url),
      "utf8",
    );
    assert.match(layout, /Geist_Mono\(\{[\s\S]*preload:\s*false/);

    const sonner = readFileSync(
      new URL("../src/components/ui/sonner.tsx", import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(sonner, /next-themes/);
    assert.match(sonner, /theme="light"/);

    const lazyToaster = readFileSync(
      new URL("../src/components/ui/lazy-toaster.tsx", import.meta.url),
      "utf8",
    );
    assert.match(lazyToaster, /pathname === "\/"/);
  });

  it("next.config.ts sets static Cache-Control headers and externalizes heavy server SDKs", () => {
    const config = readFileSync(
      new URL("../next.config.ts", import.meta.url),
      "utf8",
    );
    assert.match(config, /poweredByHeader:\s*false/);
    assert.match(config, /"twilio"/);
    assert.match(config, /"@aws-sdk\/client-bedrock-runtime"/);
    assert.match(config, /\/marketing\/:path\*/);
    assert.match(config, /\/brand\/:path\*/);
    assert.match(config, /Cache-Control/);
  });
});
