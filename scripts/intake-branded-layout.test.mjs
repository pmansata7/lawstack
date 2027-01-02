import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("branded public intake layout", () => {
  it("renders intro in aside on desktop and a single mobile intro (lg:hidden)", () => {
    const flow = readFileSync(
      join(root, "src/components/client-intake/public-intake-flow.tsx"),
      "utf8",
    );
    const chrome = readFileSync(
      join(root, "src/components/client-intake/public-intake-chrome.tsx"),
      "utf8",
    );
    assert.match(flow, /aside=\{/);
    assert.match(flow, /PublicIntakeIntroPanel[\s\S]*variant="dark"/);
    assert.match(flow, /className="[^"]*lg:hidden/);
    assert.match(flow, /PublicIntakeChrome/);
    assert.match(chrome, /hidden lg:block/);
  });

  it("forces light headline copy on the dark intro rail", () => {
    const intro = readFileSync(
      join(root, "src/components/client-intake/public-intake-intro-panel.tsx"),
      "utf8",
    );
    assert.match(intro, /dark && "!text-white"/);
  });

  it("uses shared intake chrome footer copy inside full-height paper main", () => {
    const chrome = readFileSync(
      join(root, "src/components/client-intake/public-intake-chrome.tsx"),
      "utf8",
    );
    assert.match(chrome, /Private client intake/);
    assert.match(chrome, /flex min-h-dvh flex-col/);
    assert.match(chrome, /flex flex-1 flex-col lg:flex-row/);
    assert.match(chrome, /<main[^>]*flex flex-1 flex-col bg-paper/);
    assert.doesNotMatch(chrome, /rounded-t-\[/);
    assert.ok(
      chrome.indexOf("Private client intake") < chrome.indexOf("</main>"),
      "footer must live inside <main> so short mobile screens do not expose a dark bottom void",
    );
  });
});