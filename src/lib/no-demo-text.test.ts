// Guard (2026-12-27, beta feedback "no demo data"): the mockup's sample project and companies
// must never reach users again, in page copy, placeholders or the instructions we give the AI.
// Scans every app source file under src/ (comments included, to keep it simple); test files are
// left out, since their fixtures never reach users.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const BANNED = [/\bAPAC\b/, /\bAcme\b/i, /\bHelios\b/, /Bamboo Curtain/, /Pacific Connector/, /Southeast Asia/i, /\bNorthwind\b/i];
const ALLOWED_FILES = new Set(["no-demo-text.test.ts"]);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && !ALLOWED_FILES.has(name) ? [p] : [];
  });
}

describe("no demo text", () => {
  it("no source file mentions the mockup's sample project, companies or region", () => {
    const hits: string[] = [];
    for (const f of files(join(__dirname, ".."))) {
      const text = readFileSync(f, "utf8");
      for (const re of BANNED) if (re.test(text)) hits.push(`${f.split("/src/")[1]}: ${re}`);
    }
    expect(hits).toEqual([]);
  });
});
