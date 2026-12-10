// Copies the attendee pages of the site into native/www for the app, and adds
// the app-only scripts (Capacitor and shell/native.js) to each page.
// The website itself is not changed. Run from native/: `npm run www`.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, "..", "..");
const out = join(here, "..", "www");

// Attendee pages only. Staff pages stay on the website.
const PAGES = ["index.html", "passport.html", "vote.html", "privacy.html", "support.html"];
const FILES = ["config.js", "manifest.webmanifest"];
const DIRS = ["css", "js", "assets"];

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "js"), { recursive: true });
for (const d of DIRS) cpSync(join(site, d), join(out, d), { recursive: true });
for (const f of FILES) cpSync(join(site, f), join(out, f));

cpSync(join(here, "..", "node_modules", "@capacitor", "core", "dist", "capacitor.js"), join(out, "js", "capacitor.js"));
cpSync(join(here, "..", "shell", "native.js"), join(out, "js", "native.js"));

const inject = '<script src="js/capacitor.js"></script>\n<script src="js/native.js"></script>\n';
for (const p of PAGES) {
  const src = join(site, p);
  if (!existsSync(src)) throw new Error(`Missing page: ${p}`);
  let html = readFileSync(src, "utf8");
  // Load before any of the page's own scripts so they can see window.RoadAheadNative.
  const at = html.indexOf("<script");
  const where = at >= 0 ? at : html.indexOf("</body>");
  if (where < 0) throw new Error(`Can't place the app scripts in ${p}`);
  html = html.slice(0, where) + inject + html.slice(where);
  writeFileSync(join(out, p), html);
}
console.log(`www ready: ${PAGES.length} pages`);
