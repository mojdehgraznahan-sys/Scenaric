import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { GLOSSARY } from "./glossary";

describe("glossary", () => {
  it("every definition is one short line in plain words", () => {
    for (const [id, text] of Object.entries(GLOSSARY)) {
      expect(text.length, id).toBeGreaterThan(20);
      expect(text.length, id).toBeLessThanOrEqual(140);
      expect(text, id).not.toMatch(/\n/);
      expect(text.toLowerCase(), id).not.toMatch(/schwartz|methodology|scenario logic|chapter|book/);
    }
  });

  it("every term the app uses is defined", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
      });
    const used = new Set<string>();
    for (const f of files(join(__dirname, ".."))) {
      const text = readFileSync(f, "utf8");
      const re = /<Term id="(\w+)"|define\("(\w+)"\)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) used.add(m[1] ?? m[2]);
    }
    for (const id of Array.from(used)) expect(GLOSSARY, `missing glossary entry: ${id}`).toHaveProperty(id);
  });
});
