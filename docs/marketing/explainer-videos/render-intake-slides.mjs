/**
 * Render 1920×1080 intake process slides (SVG → PNG via sharp).
 * Run: node docs/marketing/explainer-videos/render-intake-slides.mjs
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = dirname(fileURLToPath(import.meta.url));

const COLORS = {
  paper: "#faf9f6",
  navy: "#132b56",
  navyMid: "#1e3a6b",
  ink: "#3b4456",
  inkMuted: "#6b7484",
  white: "#ffffff",
  line: "rgba(19,43,86,0.12)",
};

const SLIDES = [
  {
    file: "lawstack-intake-step-01.png",
    step: "01",
    title: "Open your secure link",
    body: "No account. Only your firm's workspace can access this page.",
    mock: "link",
  },
  {
    file: "lawstack-intake-step-02.png",
    step: "02",
    title: "Tell your story",
    body: "Talk or Type — start with what happened in your own words.",
    mock: "modes",
  },
  {
    file: "lawstack-intake-step-03.png",
    step: "03",
    title: "Follow-ups & uploads",
    body: "Guided questions, progress bar, documents when your firm allows.",
    mock: "progress",
  },
  {
    file: "lawstack-intake-step-04.png",
    step: "04",
    title: "Your firm reviews",
    body: "Answers land in your matter. Counsel follows up if needed.",
    mock: "complete",
  },
];

function escapeXml(s) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function mockUi(kind) {
  switch (kind) {
    case "link":
      return `
        <rect x="360" y="520" width="1200" height="88" rx="16" fill="${COLORS.white}" stroke="${COLORS.line}" stroke-width="2"/>
        <rect x="392" y="548" width="32" height="32" rx="8" fill="${COLORS.navy}"/>
        <text x="440" y="572" font-family="system-ui, sans-serif" font-size="22" fill="${COLORS.ink}">lawstack.fyi/intake/••••••</text>
        <rect x="392" y="632" width="200" height="36" rx="8" fill="${COLORS.navy}"/>
        <text x="492" y="656" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="600" fill="${COLORS.white}">SECURE INTAKE</text>`;
    case "modes":
      return `
        <rect x="360" y="500" width="580" height="200" rx="20" fill="${COLORS.white}" stroke="${COLORS.line}" stroke-width="2"/>
        <rect x="392" y="532" width="248" height="52" rx="12" fill="${COLORS.navy}"/>
        <text x="516" y="564" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" font-weight="600" fill="${COLORS.white}">Talk</text>
        <rect x="660" y="532" width="248" height="52" rx="12" fill="${COLORS.paper}" stroke="${COLORS.line}" stroke-width="2"/>
        <text x="784" y="564" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" fill="${COLORS.ink}">Type</text>
        <rect x="392" y="608" width="516" height="72" rx="12" fill="${COLORS.paper}" stroke="${COLORS.line}" stroke-width="2"/>
        <text x="408" y="648" font-family="system-ui, sans-serif" font-size="16" fill="${COLORS.inkMuted}">What happened, key dates, who was involved…</text>
        <rect x="980" y="500" width="580" height="200" rx="20" fill="${COLORS.white}" stroke="${COLORS.line}" stroke-width="2"/>
        <text x="1008" y="544" font-family="system-ui, sans-serif" font-size="16" fill="${COLORS.inkMuted}">Assistant</text>
        <text x="1008" y="580" font-family="system-ui, sans-serif" font-size="17" fill="${COLORS.ink}">Thanks — tell me a bit more about…</text>`;
    case "progress":
      return `
        <text x="360" y="520" font-family="system-ui, sans-serif" font-size="16" fill="${COLORS.inkMuted}">Progress</text>
        <text x="1520" y="520" text-anchor="end" font-family="system-ui, sans-serif" font-size="16" font-weight="600" fill="${COLORS.ink}">60%</text>
        <rect x="360" y="536" width="1200" height="10" rx="5" fill="${COLORS.line}"/>
        <rect x="360" y="536" width="720" height="10" rx="5" fill="${COLORS.navy}"/>
        <rect x="360" y="580" width="1200" height="120" rx="16" fill="${COLORS.white}" stroke="${COLORS.line}" stroke-width="2"/>
        <text x="388" y="620" font-family="system-ui, sans-serif" font-size="17" font-weight="600" fill="${COLORS.navy}">When did this happen?</text>
        <rect x="388" y="640" width="1144" height="44" rx="10" fill="${COLORS.paper}" stroke="${COLORS.line}" stroke-width="2"/>
        <rect x="360" y="720" width="420" height="48" rx="12" fill="${COLORS.paper}" stroke="${COLORS.line}" stroke-width="2"/>
        <text x="388" y="750" font-family="system-ui, sans-serif" font-size="15" fill="${COLORS.ink}">+ Upload a document</text>`;
    case "complete":
      return `
        <rect x="360" y="500" width="1200" height="220" rx="20" fill="#ecfdf5" stroke="rgba(6,78,59,0.15)" stroke-width="2"/>
        <circle cx="408" cy="552" r="16" fill="#047857"/>
        <path d="M400 552 L405 557 L418 544" stroke="${COLORS.white}" stroke-width="3" fill="none" stroke-linecap="round"/>
        <text x="440" y="548" font-family="system-ui, sans-serif" font-size="22" font-weight="600" fill="#064e3b">Thank you — we have what we need for now</text>
        <text x="440" y="582" font-family="system-ui, sans-serif" font-size="17" fill="#065f46">Your legal team will review your answers in Lawstack.</text>
        <rect x="440" y="608" width="320" height="40" rx="10" fill="${COLORS.white}" stroke="rgba(6,78,59,0.12)" stroke-width="2"/>
        <text x="456" y="634" font-family="system-ui, sans-serif" font-size="14" fill="${COLORS.ink}">Matter inbox · organized transcript</text>`;
    default:
      return "";
  }
}

function slideSvg(slide) {
  const title = escapeXml(slide.title);
  const body = escapeXml(slide.body);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1920" height="1080" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg">
  <rect width="1920" height="1080" fill="${COLORS.paper}"/>
  <rect x="0" y="0" width="1920" height="8" fill="${COLORS.navy}"/>
  <text x="120" y="160" font-family="system-ui, sans-serif" font-size="20" font-weight="600" letter-spacing="0.2em" fill="${COLORS.inkMuted}">CLIENT INTAKE</text>
  <rect x="120" y="188" width="72" height="72" rx="14" fill="${COLORS.navy}"/>
  <text x="156" y="238" text-anchor="middle" font-family="system-ui, sans-serif" font-size="26" font-weight="700" fill="${COLORS.white}">${slide.step}</text>
  <text x="216" y="242" font-family="Georgia, 'Times New Roman', serif" font-size="56" font-weight="600" fill="${COLORS.navy}">${title}</text>
  <text x="120" y="310" font-family="system-ui, sans-serif" font-size="26" fill="${COLORS.ink}">${body}</text>
  ${mockUi(slide.mock)}
</svg>`;
}

async function main() {
  for (const slide of SLIDES) {
    const svg = slideSvg(slide);
    const out = join(ROOT, slide.file);
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    writeFileSync(out, png);
    console.log("Wrote", out);
  }
}

await main();
