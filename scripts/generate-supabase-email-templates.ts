import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  renderSupabaseStaticTemplate,
  type SupabaseStaticTemplateKey,
} from "../src/lib/email/supabase-hook";

const TEMPLATE_KEYS: SupabaseStaticTemplateKey[] = [
  "magic_link",
  "confirmation",
  "recovery",
  "invite",
  "email_change",
  "reauthentication",
];

const outDir = resolve(process.cwd(), "supabase/templates");
mkdirSync(outDir, { recursive: true });

for (const key of TEMPLATE_KEYS) {
  const { subject, html } = renderSupabaseStaticTemplate(key, "{{ .SiteURL }}");
  const outPath = resolve(outDir, `${key}.html`);
  writeFileSync(outPath, `${html}\n`, "utf8");
  console.log(`Generated supabase/templates/${key}.html (Subject: "${subject}")`);
}
