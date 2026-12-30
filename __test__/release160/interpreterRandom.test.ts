import { describe, expect, it } from "vitest";
import { compile } from "@/storedFunctions/compile";
import { startRun } from "@/storedFunctions/limits";
import { Pattern } from "@/storedFunctions/pattern";
import {
  random,
  randomFunction,
  randomPattern,
  randomText,
  show,
  VALUES,
} from "./random";

// The same cases on every run. To look for more, change the seed and raise the
// count: 180,000 of each kind took half a minute.
const SEED = 160;
const COUNT = 3000;
const breathe = () => new Promise((resolve) => setTimeout(resolve));

const attempt = (compute: () => unknown) => {
  try {
    return show(compute());
  } catch (error) {
    return `throws ${(error as Error).message}`;
  }
};

describe("compared with JavaScript itself", () => {
  it("random functions", async () => {
    const source = random(SEED);
    const seen = new Set<string>();
    const different: string[] = [];
    for (let i = 0; i < COUNT; i++) {
      if (i % 100 === 0) await breathe();
      const text = randomFunction(source);
      let original;
      try {
        // Only here: the package never does this.
        original = (0, eval)(text);
      } catch {
        continue; // two variables of the same name, or the like
      }
      seen.add(text);
      const expected = attempt(() => original(VALUES, 4));
      const got = attempt(() => compile(text)([VALUES, 4]));
      const bothThrow =
        expected.startsWith("throws") && got.startsWith("throws");
      if (got !== expected && !bothThrow)
        different.push(`${text}\n  expected ${expected}\n  got ${got}`);
    }
    expect(different).toEqual([]);
    // A generator that repeats itself would prove little.
    expect(seen.size).toBeGreaterThan(COUNT * 0.8);
  });

  it("random patterns", async () => {
    const source = random(SEED);
    const seen = new Set<string>();
    const different: string[] = [];
    let matched = 0;
    for (let i = 0; i < COUNT; i++) {
      if (i % 100 === 0) await breathe();
      const [pattern, flags] = randomPattern(source);
      // V8 also starts in the middle of an emoji with the flag "u".
      const text = randomText(source).replace(
        /😀/g,
        flags === "u" ? "e" : "$&"
      );
      seen.add(`/${pattern}/${flags} ${text}`);
      const expected = show(
        [...text.matchAll(new RegExp(pattern, `${flags}g`))].map((match) => [
          match.index,
          ...match,
        ])
      );
      const got = attempt(() =>
        startRun(() =>
          new Pattern(pattern, `${flags}g`)
            .all(text)
            .map(({ index, groups }) => [index, ...groups])
        )
      );
      if (expected !== "[]") matched++;
      if (got !== expected && !/takes too long/.test(got))
        different.push(`/${pattern}/${flags} on ${JSON.stringify(text)}`);
    }
    expect(different).toEqual([]);
    expect(seen.size).toBeGreaterThan(COUNT * 0.9);
    expect(matched).toBeGreaterThan(COUNT / 3);
  });
});
