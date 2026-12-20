/**
 * What the copy says about compression settings, read from the code that has them rather than typed again.
 *
 * Two places sell compress-to-a-size with numbers in the sentence: the size pages (tools/size-pages.mjs) and the
 * Pro feature copy (tools/pro-copy.mjs, which /pro/, the locked controls and the Pro panel all read). Both say the
 * same three things — the free presets top out at Balanced, Pro's search has more settings and starts sharper than
 * that, and it bottoms out at Smallest — so both read them from here, and the build refuses either sentence the
 * moment src/lib/compress.ts or src/pro/compress-target.ts stops making it true.
 *
 * Parsed by exact line. A line that does not match the shape this reads fails the build rather than being skipped.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

/** The free presets, by key: { key, name, note, dpi, quality }. */
function readPresets() {
  const block = /export const PRESETS: Preset\[\] = \[\n([\s\S]*?)\n\];/.exec(read('src/lib/compress.ts'));
  if (!block) throw new Error('compress-facts: PRESETS not found in src/lib/compress.ts');
  const line = /^ {2}\{ key: '([a-z]+)', name: '([^']+)', note: '([^']+)', targetDpi: (\d+), quality: ([\d.]+) \},$/;
  const presets = block[1].split('\n').map((l) => {
    const m = line.exec(l);
    if (!m) throw new Error(`compress-facts: a PRESETS line is not the shape this reads: ${JSON.stringify(l)}`);
    return { key: m[1], name: m[2], note: m[3], dpi: Number(m[4]), quality: Number(m[5]) };
  });
  if (presets.length !== 3) throw new Error(`compress-facts: expected 3 presets, read ${presets.length}`);
  const byKey = Object.fromEntries(presets.map((p) => [p.key, p]));
  for (const key of ['balanced', 'smaller', 'smallest']) {
    if (!byKey[key]) throw new Error(`compress-facts: the copy names the '${key}' preset and src/lib/compress.ts has none`);
  }
  // "The free presets go no sharper than Balanced" is only written while Balanced is the sharpest of them.
  if (presets.some((p) => p.dpi > byKey.balanced.dpi || p.quality > byKey.balanced.quality)) {
    throw new Error('compress-facts: the copy says Balanced is the sharpest free preset, and src/lib/compress.ts has a sharper one');
  }
  return byKey;
}

/** The target search's settings, sharpest first, and the source's trimmed lines. */
function readLadder() {
  const src = read('src/pro/compress-target.ts');
  const ladder = /export const LADDER: readonly Step\[\] = \[\n([\s\S]*?)\n\];/.exec(src);
  if (!ladder) throw new Error('compress-facts: LADDER not found in src/pro/compress-target.ts');
  const steps = ladder[1].split('\n').map((l) => {
    const m = /^ {2}\{ dpi: (\d+), quality: ([\d.]+) \},$/.exec(l);
    if (!m) throw new Error(`compress-facts: a LADDER line is not the shape this reads: ${JSON.stringify(l)}`);
    return { dpi: Number(m[1]), quality: Number(m[2]) };
  });
  return { steps, lines: src.split('\n').map((l) => l.trim()) };
}

export const PRESETS = readPresets();
const { steps, lines } = readLadder();
export const LADDER = steps;
export const LADDER_TOP = steps[0];

// "It goes no further than Smallest": the floor is Smallest's exact setting, it is tried first, and nothing on the
// ladder is harsher.
const floor = steps[steps.length - 1];
if (!(floor.dpi === PRESETS.smallest.dpi && floor.quality === PRESETS.smallest.quality
  && lines.includes('export const FLOOR_INDEX = LADDER.length - 1;')
  && lines.includes('const floor = await pass(LADDER[FLOOR_INDEX], passes);')
  && steps.every((s) => s.dpi >= floor.dpi && s.quality >= floor.quality))) {
  throw new Error('compress-facts: the copy says Pro\'s target search stops at Smallest, and src/pro/compress-target.ts no longer does');
}
// "Pro also tries sharper settings than Balanced": its ladder starts above the free ceiling.
if (!(LADDER_TOP.dpi > PRESETS.balanced.dpi && LADDER_TOP.quality > PRESETS.balanced.quality)) {
  throw new Error('compress-facts: the copy says Pro tries sharper settings than Balanced, and its ladder no longer starts above it');
}
// "Including steps between the free ones": at least one ladder step sits strictly between two free presets' dpi.
const freeDpi = Object.values(PRESETS).map((p) => p.dpi).sort((a, b) => a - b);
if (!steps.some((s) => freeDpi.some((lo, i) => i + 1 < freeDpi.length && s.dpi > lo && s.dpi < freeDpi[i + 1]))) {
  throw new Error('compress-facts: the copy says Pro has steps between the free presets, and its ladder has none');
}
