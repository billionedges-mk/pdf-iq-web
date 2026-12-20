/**
 * The compress-to-a-size landing pages: /compress-pdf-to-100kb/, /compress-pdf-to-200kb/, /compress-pdf-to-500kb/.
 *
 * THREE, NOT SIX. Six were built on 20 December (50 KB, 100 KB, 200 KB, 500 KB, 1 MB, 2 MB); three were approved for
 * publication. The other three, and the "roomy" advice only 1 MB and 2 MB used, are in git history at 94b8c62.
 *
 * WHY THEY EXIST. People search for "compress pdf to 100kb" and its siblings in large numbers, and the site had no
 * page for any of them. Compressing to a size you choose is Pro's, on this website only — so the demand and the
 * product line up, and each page is the compress tool itself, set up for that size: the free preset worth trying
 * first is selected, the Pro size box is filled in, and the result says whether this file came in under the size.
 *
 * NO SIZE CLAIMS. Nothing here states or implies what a file compresses to. The real-document measurement of
 * 20 December found the free settings reached every target from 100 KB up on all three test documents — that is why
 * the Pro section says to try the free settings first, and why it sells sharpness, not a smaller file. It is still
 * three documents, so no page states a rate. What these pages say is arithmetic (bytes, kilobyte conventions, a budget divided by pages), what the
 * tool does, and what to do when a size cannot be reached. The only before-and-after anyone sees is their own file's,
 * measured in front of them.
 *
 * NOT DOORWAYS. Pages that differ only by a number would be. These differ in what the page does on load (which
 * preset is selected, what the size box holds, what the result is measured against) and in the advice: 100 KB is a
 * tight budget, 200 KB and 500 KB a middle one. The two middle pages share their advice and differ in their
 * arithmetic — that is the weakest point, and it is said so rather than padded with invented context about who needs
 * which size. We have no evidence about any portal's rules, so none are named.
 *
 * WHAT THE COPY RESTS ON IS READ FROM THE CODE, not typed again here: tools/compress-facts.mjs reads the preset names
 * and Pro's ladder, and refuses the build if "Pro stops at Smallest", "it starts sharper than Balanced" or "it has steps
 * between the free ones" stops being true. /pro/ reads the same module, so the two cannot drift apart.
 */
import { PRESETS as P, LADDER, LADDER_TOP as TOP } from './compress-facts.mjs';
import { PRO_COPY } from './pro-copy.mjs';

// The preset names, Pro's ladder and every claim about them are read and checked in tools/compress-facts.mjs.
const TARGET = PRO_COPY.find((c) => c.key === 'target');
if (!TARGET) throw new Error('size-pages: no target entry in tools/pro-copy.mjs');

// ---------------------------------------------------------------- arithmetic

/** The site's own units (src/lib/format.ts and compress-target.ts's UNIT): a kilobyte is 1,024 bytes. */
const BINARY = { KB: 1024, MB: 1024 * 1024 };
const DECIMAL = { KB: 1000, MB: 1000 * 1000 };
const n = (x) => x.toLocaleString('en-GB');

/**
 * A share of a budget, in the site's units, rounded DOWN to one decimal: 204.8 KB, 10 KB, 41.9 KB. Down, because it is
 * a budget — "205 KB a page" across ten pages adds up to more than 2 MB.
 */
function kb(bytes) {
  const down = (x) => Math.floor(x * 10) / 10;
  const k = bytes / 1024;
  return k >= 1024 ? `${down(k / 1024)} MB` : `${down(k)} KB`;
}

/** The largest size someone can type into the size box that is under the limit by either convention. */
function safeEntry(amount, unit) {
  const limit = amount * DECIMAL[unit];
  if (unit === 'MB') {
    const tenths = Math.floor((limit / BINARY.MB) * 10) / 10;
    if (tenths >= 1) return { text: `${tenths} MB`, bytes: Math.floor(tenths * BINARY.MB) };
  }
  const k = Math.floor(limit / BINARY.KB);
  return { text: `${k} KB`, bytes: k * BINARY.KB };
}

// ---------------------------------------------------------------- the advice, by how tight the budget is

const split = '<a href="/split/">Split PDF</a>';
const ADVICE = {
  tight: {
    start: 'smallest',
    first: (T) => `<strong>${P.smallest.name}</strong> is selected for you on this page. It is the harshest setting
         here &mdash; ${P.smallest.note} &mdash; and starting there answers the real question first: whether this file
         can get under ${T} at all. If it comes in under, try ${P.smaller.name} or ${P.balanced.name} for a sharper
         copy, and keep the sharpest one that is still under ${T}.`,
    ifNot: (T) => `None of the three settings goes further than ${P.smallest.name}, and Pro's compress-to-a-size stops
         there too. What is left is making the file hold less. With ${split} you can take out only the pages that are needed, or cut the file into parts and
         send them separately. If you made the scan yourself, scanning again in greyscale or at a lower resolution
         starts from less: one colour channel instead of three, or fewer pixels on every page.`,
  },
  middle: {
    start: 'smaller',
    first: (T) => `<strong>${P.smaller.name}</strong> is selected for you on this page &mdash; ${P.smaller.note}. It
         sits between the other two settings, so one run tells you which way to go: if the result is under ${T}, try
         ${P.balanced.name} for a sharper copy and keep it if it is still under; if it is over, try ${P.smallest.name}.`,
    ifNot: (T) => `If even ${P.smallest.name} leaves it over ${T}, none of the three settings will do better, and
         Pro's compress-to-a-size stops at ${P.smallest.name} too. The result says
         which images were re-encoded and which were left alone, and why. After that, the way down is fewer pages:
         ${split} takes out the ones you need, or cuts the file into parts.`,
  },
};

// ---------------------------------------------------------------- the pages

const TARGETS = [
  { amount: 100, unit: 'KB', group: 'tight' },
  { amount: 200, unit: 'KB', group: 'middle' },
  { amount: 500, unit: 'KB', group: 'middle' },
];

const DESCRIBE = {
  tight: (T) => `Compress a PDF toward ${T} without uploading it. Starts on the harshest setting, so you learn first whether ${T} can be reached — and says so plainly when it can't.`,
  middle: (T) => `Compress a PDF to fit ${T}, without uploading it. Starts on the middle setting, measures the result against ${T}, and tells you which way to go next.`,
};

export const SIZE_PAGES = TARGETS.map((t) => {
  const label = `${t.amount} ${t.unit}`;
  const advice = ADVICE[t.group];
  return {
    slug: `compress-pdf-to-${t.amount}${t.unit.toLowerCase()}`,
    name: `Compress PDF to ${label}`,
    entry: 'compress',
    // The page body is compress.html, set up for this size by tools/build.mjs; the icon and the lastmod follow it.
    from: 'compress',
    size: { ...t, label, bytes: t.amount * BINARY[t.unit], start: advice.start },
    title: `Compress PDF to ${label} — no upload, the file stays on your device`,
    description: DESCRIBE[t.group](label),
    ogSubject: `Compress a PDF to ${label}`,
    ogLine: 'Your files never leave your device',
  };
});

/** What replaces compress.html's heading block on a size page. */
export function sizeHead(page) {
  const { label } = page.size;
  return [
    `<h1 class="page-title">Compress PDF to ${label}</h1>`,
    `<p class="page-lede">Aim a PDF at ${label}. It never leaves this tab, and the result is measured against ${label} before you save.</p>`,
  ];
}

/** The section under the tool, in place of compress.html's questions. */
export function sizeGuide(page) {
  const { amount, unit, label: T, bytes, group } = page.size;
  const decimal = amount * DECIMAL[unit];
  const safe = safeEntry(amount, unit);
  if (safe.bytes > decimal || safe.bytes > bytes) throw new Error(`size-pages: ${safe.text} is not under ${T} by both counts`);
  const advice = ADVICE[group];
  const app = TARGET.inApp
    ? 'The Android app has it too.'
    : 'Compressing to a size is on this website only; the Android app does not have it.';
  return `      <section class="sizeguide prose" aria-labelledby="sizeguide-what">
      <h2 id="sizeguide-what">What ${T} means</h2>
      <p>${T} here is ${n(bytes)} bytes: this site counts a kilobyte as 1,024 bytes, and so does the size
         reported on the result. Some limits count 1,000 instead, and by that count ${T} is ${n(decimal)} bytes,
         ${n(bytes - decimal)} fewer. If you do not know which one you are working to, aim for ${safe.text}, which is
         under both.</p>
      <p>The budget is for the whole file. Across 10 pages, ${T} is ${kb(bytes / 10)} a page; across 50 pages,
         ${kb(bytes / 50)}. A scanned page is a picture of the page, so its share goes on the picture. Text, fonts and
         vector drawings are copied unchanged at every setting here, so they cost the same whichever you choose.</p>

      <h2>Which setting to try first</h2>
      <p>${advice.first(T)}</p>
      <p>One thing to check after ${P.smallest.name}: any barcode. At ${P.smallest.dpi} dpi its bars can begin to run
         together, so a scanner may struggle with it even while the words around it are still clear to read.</p>

      <h2>If it will not go under ${T}</h2>
      <p>${advice.ifNot(T)}</p>

      <h2>The sharpest copy under ${T}, with Pro</h2>
      <p>Try the free settings first: they may well be all you need to get under ${T}. What Pro's compress-to-a-size
         adds is quality. The free settings go no sharper than ${P.balanced.name}, at ${P.balanced.dpi} dpi; Pro has
         ${LADDER.length} settings, from ${TOP.dpi} dpi down to ${P.smallest.name}'s ${P.smallest.dpi}, including steps between
         the free ones. It runs ${P.smallest.name} first, to find out whether ${T} can be reached at all, then works
         back toward the sharpest setting that still fits. Each attempt is a real compression of your original,
         measured, and what you keep is the sharpest copy under ${T}, in one step &mdash; or a plain answer that it
         cannot be met, with the size ${P.smallest.name} reached. It goes no further than ${P.smallest.name}, so it
         never gets a file smaller than the free settings can. On this page the size box is already set to ${T}.
         ${app} <a href="/pro/">What Pro is</a>.</p>
      </section>`;
}

/** Links between /compress/ and every size page, both ways. `here` is the page they sit on. */
export function sizeLinks(here) {
  const items = SIZE_PAGES.filter((p) => p.slug !== here)
    .map((p) => `<a href="/${p.slug}/">${p.size.label}</a>`);
  const lead = here === 'compress'
    ? 'Working to a size? These open this tool set up for it:'
    : 'Other sizes:';
  const back = here === 'compress' ? '' : ` Or <a href="/compress/">compress without a target</a>.`;
  return `      <nav class="sizelinks" aria-label="Compress to a set size">
        <p>${lead} ${items.join(' &middot; ')}.${back}</p>
      </nav>`;
}
