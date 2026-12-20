/**
 * Compress PDF.
 *
 * No number on this page is predicted. Before the work runs, the page describes what it
 * is going to do (how many images, at what target) and how long the document is. It does
 * not say how small the result will be, because it does not know — and a projected size
 * that turns out wrong is worse than no projection at all.
 */

import { PDFDocument } from 'pdf-lib';
import { PRESETS, STAGES, analyse, compress, describeCompressed, explainNoGain, harderOffer, noGainFoot, type Analysis, type CompressResult, type Preset, worthIt, worthShowing } from '../lib/compress.js';
import { openPdf } from '../lib/open-pdf.js';
import { ToolShell, Progress, wireDropzone, acceptPdf, saveFile, $, $$, warnWhileBusy } from '../lib/ui.js';
import { formatBytes, plural, suffixName, percent } from '../lib/format.js';
import { wireNextLinks, claimIncoming } from '../lib/handoff.js';
import * as E from '../lib/errors.js';

const shell = new ToolShell();
const progress = new Progress(document, STAGES);

let file: File | null = null;
let sourceBytes: Uint8Array | null = null;
let doc: PDFDocument | null = null;
let analysis: Analysis | null = null;
/**
 * A size page (/compress-pdf-to-100kb/ and its siblings, tools/size-pages.mjs) is this tool set up for one size: the
 * heading block carries the size in bytes, its label, and the free preset worth trying first. Absent on /compress/.
 */
const sizePage = $<HTMLElement>('[data-size-target]')?.dataset;
const sizeTarget = sizePage ? Number(sizePage.sizeTarget) : null;
const sizeLabel = sizePage?.sizeLabel ?? '';
const startPreset: Preset = PRESETS.find((p) => p.key === sizePage?.sizeStart) ?? PRESETS[0];

let preset: Preset = startPreset;
let result: CompressResult | null = null;
let controller: AbortController | null = null;
let busy = false;

warnWhileBusy(() => busy);

/** The finished file, so the "next" links can carry it to the following tool. */
let lastResult: { bytes: Uint8Array; name: string } | null = null;
wireNextLinks(document, () => lastResult);

// ---------------------------------------------------------------- intake

const input = $<HTMLInputElement>('[data-file-input]')!;
const zone = $('[data-dropzone]')!;
wireDropzone(zone, input, (files) => void take(files[0]));

async function take(f: File, password?: string): Promise<void> {
  file = f;
  const facts = { name: f.name, size: f.size, type: f.type };

  const accepted = await acceptPdf(f);
  if (!accepted.ok) return shell.fail(accepted.error);
  sourceBytes = accepted.bytes;

  await parse(facts, password);
}

async function parse(facts: E.FileFacts, password?: string): Promise<void> {
  if (!sourceBytes) return;
  shell.announce('Reading the document.');

  const opened = await openPdf(sourceBytes, facts, password);
  if (!opened.ok) return shell.fail(opened.error);

  doc = opened.value.doc;
  sourceBytes = opened.value.bytes;

  try {
    analysis = await analyse(doc, file!.size);
  } catch (err) {
    return shell.fail(E.classify(err, facts));
  }

  renderSelected();
  shell.show('selected');
}

// ------------------------------------------------------------- selected view

function renderSelected(): void {
  if (!file || !analysis) return;

  $('[data-file-name]')!.textContent = file.name;

  // Everything in this line is read from the document, not assumed.
  const bits = [formatBytes(file.size), plural(analysis.pageCount, 'page')];
  if (analysis.images.length) bits.push(plural(analysis.images.length, 'image'));
  bits.push(analysis.hasText ? 'has a text layer' : 'scanned, no text layer');
  $('[data-file-meta]')!.textContent = bits.join(' · ');

  $('[data-signed-note]')!.hidden = !analysis.signed;

  // A size page says, before any work, when the file is already under its size: measured, so it can be said.
  const fit = $('[data-size-fit]');
  if (fit) {
    const under = sizeTarget != null && file.size <= sizeTarget;
    fit.hidden = !under;
    fit.textContent = under
      ? `This file is already under ${sizeLabel}: ${file.size.toLocaleString('en-GB')} bytes, against ${sizeTarget!.toLocaleString('en-GB')}. Compressing it is optional.`
      : '';
  }

  renderPresets();
  renderPlan();

  // Pro: compress to a target resolution or size (docs/compress-to-target.md). Absent from a
  // flag-off build: the branch is dropped, and with it everything under src/pro/.
  if (__PDFIQ_PRO__) {
    const host = $('[data-pro-target]');
    if (host) {
      void import('../pro/compress-target-ui.js').then((m) => m.mountTarget(host as HTMLElement, {
        state: () => (file && analysis ? { fileName: file.name, fileSize: file.size, analysis } : null),
        source: () => file,
        offerHost: () => $('[data-pro-target-offer]'),
        pass: async ({ preset: which, plan, label, signal }) => {
          // Every pass from the original file: a previous pass mutated its own copy.
          const fresh = await PDFDocument.load(sourceBytes!, { updateMetadata: false });
          const freshAnalysis = await analyse(fresh, file!.size);
          const r = await compress(fresh, file!.size, freshAnalysis, {
            preset: which,
            plan,
            stripMetadata: $<HTMLInputElement>('[data-strip-meta]')!.checked,
            signal,
            onProgress: (done, total, stage) => {
              const detail = stage === 1 && total ? `image ${Math.min(done + 1, total)} of ${total}` : STAGES[stage] ?? '';
              progress.set(done, total, stage, `${label} · ${detail}`);
            },
          });
          return { result: r, analysis: freshAnalysis };
        },
        // `inPlace` runs without taking the screen: no view swap, no progress card, no focus move. A target run
        // that ends in "this cannot be done" has nothing to show on a result screen, and swapping the whole view out
        // and back for it cost the answer its place — measured 24 September 2026: the processing view takes focus
        // (its heading carries data-focus) and, when the view flips back, focus is left on a heading that is now
        // hidden, while the answer renders in the options block wherever the reader happens to be scrolled. The
        // caller drives its own button instead; see src/pro/compress-target-ui.ts.
        begin: (opts) => {
          controller = new AbortController();
          busy = true;
          if (!opts?.inPlace) {
            shell.show('processing');
            progress.start();
            shell.announce('Compressing to a target.');
          }
          return controller.signal;
        },
        announce: (text) => shell.announce(text),
        end: () => {
          progress.stop();
          busy = false;
        },
        showResult: (r, note) => {
          result = r;
          renderResult(r, null);
          const line = $('[data-pro-target-note]');
          if (line) { line.textContent = note; line.hidden = false; }
        },
        fail: (err) => shell.fail(E.classify(err, { name: file!.name, size: file!.size, type: file!.type })),
      }));
    }
  }
}

function renderPresets(): void {
  const host = $('[data-presets]')!;
  host.textContent = '';
  for (const p of PRESETS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preset';
    button.setAttribute('aria-pressed', String(p.key === preset.key));
    if (p.key === preset.key) {
      const ring = document.createElement('span');
      ring.className = 'preset__ring';
      ring.setAttribute('aria-hidden', 'true');
      button.appendChild(ring);
    }
    const name = document.createElement('span');
    name.className = 'preset__name';
    name.textContent = p.name;
    const note = document.createElement('span');
    note.className = 'preset__note';
    note.textContent = p.note;
    button.append(name, note);
    button.addEventListener('click', () => {
      preset = p;
      renderPresets();
      renderPlan();
    });
    host.appendChild(button);
  }
}

/** What we are about to do — facts about this document, not a projected size. */
function renderPlan(): void {
  const el = $('[data-plan]')!;
  if (!analysis) { el.textContent = ''; return; }

  const n = analysis.recompressible.length;
  if (n === 0) {
    const total = analysis.images.length;
    el.textContent = total === 0
      ? 'This document holds no images, so there is very little here that compressing can change.'
      : `None of its ${total} images are in a form worth rebuilding. We will try, and tell you honestly if nothing moves.`;
    return;
  }

  const above = analysis.recompressible.filter((i) => i.dpi != null && i.dpi > preset.targetDpi).length;
  const parts = [`${plural(n, 'image')} will be re-encoded at quality ${Math.round(preset.quality * 100)}`];
  if (above) parts.push(`${above} of them scaled down to ${preset.targetDpi} dpi`);
  if (analysis.skipReasons.size) {
    const skipped = analysis.images.length - n;
    parts.push(`${skipped} left alone`);
  }
  el.textContent = `${parts.join(', ')}.`;
}

$('[data-replace]')?.addEventListener('click', () => reset());
$$('[data-again]').forEach((b) => b.addEventListener('click', () => reset()));
$('[data-strip-meta]')?.addEventListener('change', () => renderPlan());

// ---------------------------------------------------------------- run

$('[data-start]')?.addEventListener('click', () => void run(preset));

async function run(which: Preset, explicit = false): Promise<void> {
  // One run at a time: a second start orphaned the first and reset its results.
  if (busy) return;
  if (!doc || !analysis || !file || !sourceBytes) return;

  // Each run starts from a clean parse: a previous pass mutated the object graph.
  const facts = { name: file.name, size: file.size, type: file.type };
  let fresh: PDFDocument;
  try {
    fresh = await PDFDocument.load(sourceBytes, { updateMetadata: false });
  } catch (err) {
    return shell.fail(E.classify(err, facts));
  }
  const freshAnalysis = await analyse(fresh, file.size);

  controller = new AbortController();
  busy = true;
  shell.show('processing');
  progress.start();
  shell.announce('Compressing.');

  const stripMeta = $<HTMLInputElement>('[data-strip-meta]')!.checked;

  try {
    result = await compress(fresh, file.size, freshAnalysis, {
      preset: which,
      stripMetadata: stripMeta,
      signal: controller.signal,
      onProgress: (done, total, stage) => {
        const detail = stage === 1 && total
          ? `image ${Math.min(done + 1, total)} of ${total}`
          : STAGES[stage] ?? '';
        progress.set(done, total, stage, detail);
      },
    });
  } catch (err) {
    progress.stop();
    busy = false;
    if (err instanceof DOMException && err.name === 'AbortError') {
      shell.show('selected');
      shell.announce('Stopped. Nothing was changed.');
      return;
    }
    return shell.fail(E.classify(err, facts));
  }

  progress.stop();
  busy = false;
  analysis = freshAnalysis;

  const show = explicit
    ? worthShowing(result.beforeBytes, result.afterBytes)
    : worthIt(result.beforeBytes, result.afterBytes);
  if (show) renderResult(result, which);
  else renderNoGain(result, which);
}

$('[data-stop]')?.addEventListener('click', () => {
  controller?.abort();
});

// ---------------------------------------------------------------- outcomes

/**
 * The result screen. `which` is the preset that ran, or null for a Pro target pass (which picks its own settings, so
 * there is no harder preset to offer after it).
 */
function renderResult(r: CompressResult, which: Preset | null): void {
  const targetNote = $('[data-pro-target-note]');
  if (targetNote) targetNote.hidden = true;
  const saved = r.beforeBytes - r.afterBytes;
  $('[data-res-name]')!.textContent = file!.name;
  $('[data-res-pages]')!.textContent = plural(analysis!.pageCount, 'page');
  $('[data-after]')!.textContent = formatBytes(r.afterBytes);
  $('[data-before]')!.textContent = formatBytes(r.beforeBytes);
  $('[data-saved]')!.textContent = `${percent(saved / r.beforeBytes)} smaller`;
  $('[data-res-how]')!.textContent = describeCompressed(r);
  $('[data-signed-warning]')!.hidden = !r.signed;

  // On a size page, this result against the page's size — in exact bytes, because the rounded size above can read
  // "100 KB" for a file a few hundred bytes over 100 KB.
  const verdict = $('[data-size-verdict]');
  if (verdict) {
    verdict.hidden = sizeTarget == null;
    if (sizeTarget != null) {
      const exact = r.afterBytes.toLocaleString('en-GB');
      verdict.textContent = r.afterBytes <= sizeTarget
        ? `Under ${sizeLabel}: ${exact} bytes, against a limit of ${sizeTarget.toLocaleString('en-GB')}.`
        : `Still over ${sizeLabel}, by ${(r.afterBytes - sizeTarget).toLocaleString('en-GB')} bytes (${exact} against ${sizeTarget.toLocaleString('en-GB')}).`;
    }
  }

  const outName = suffixName(file!.name, '-small');
  lastResult = { bytes: r.bytes, name: outName };
  const save = $<HTMLButtonElement>('[data-save]')!;
  save.textContent = `Save ${outName}`;
  save.onclick = () => saveFile(r.bytes, outName);

  // "Try smaller" only when a harder preset would actually change this file: the same decision the no-gain card uses,
  // and the button names the setting it runs rather than promising a smaller file it has not measured.
  const smaller = $<HTMLButtonElement>('[data-try-smaller]')!;
  const offer = which ? harderOffer(analysis!, which) : null;
  smaller.hidden = !offer?.preset;
  if (offer?.preset) {
    const target = offer.preset;
    smaller.textContent = `Try the ${target.name} setting`;
    smaller.onclick = () => void run(target, true);
  } else {
    smaller.onclick = null;
  }

  shell.show('result');
  shell.announce(`Done. ${formatBytes(r.beforeBytes)} became ${formatBytes(r.afterBytes)}.`);
}

function renderNoGain(r: CompressResult, which: Preset): void {
  const saved = r.beforeBytes - r.afterBytes;
  $('[data-nogain-delta]')!.textContent = `${formatBytes(r.beforeBytes)} → ${formatBytes(r.afterBytes)}`;
  $('[data-nogain-pct]')!.textContent = saved > 0
    ? `${percent(saved / r.beforeBytes, 1)} smaller`
    : 'no smaller at all';
  $('[data-nogain-why]')!.textContent = explainNoGain(analysis!, which, r);
  const foot = $('[data-nogain-foot]')!;
  foot.textContent = noGainFoot(analysis!);
  foot.hidden = !foot.textContent;

  // Only offer a harder pass when it would actually change this file. Both numbers the
  // decision rests on are the ones already used to write the sentence above the button.
  const offer = r.imagesUndecodable > 0 && r.imagesRecompressed === 0
    ? { preset: null, note: '', nothingLeft: '' }
    : harderOffer(analysis!, which);
  const harder = $<HTMLButtonElement>('[data-harder]')!;
  const note = $('[data-nogain-harder-note]')!;
  harder.hidden = !offer.preset;
  note.hidden = !offer.preset;
  if (offer.preset) {
    const target = offer.preset;
    harder.textContent = `Try the ${target.name} setting anyway`;
    note.textContent = offer.note;
    // Explicit: the user has been told it is not worth it and asked regardless, so the
    // result is shown rather than measured and thrown away.
    harder.onclick = () => void run(target, true);
  } else {
    harder.onclick = null;
  }

  $('[data-keep]')!.onclick = () => reset();

  shell.show('nogain');
  // The operation, not a verdict on the document: this tool only rewrites images.
  shell.announce('Compressing did not make this file meaningfully smaller.');
}

// ---------------------------------------------------------------- password

$('[data-err-password]')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const pw = $<HTMLInputElement>('[data-password-input]')!.value;
  if (!file || !pw) return;
  void parse({ name: file.name, size: file.size, type: file.type }, pw);
});

// ---------------------------------------------------------------- reset

function reset(): void {
  controller?.abort();
  progress.stop();
  busy = false;
  file = null;
  sourceBytes = null;
  doc = null;
  analysis = null;
  result = null;
  preset = startPreset;
  shell.show('empty');
}

// A file handed over from another tool's "next" links. Nothing happens on a normal
// visit; claimIncoming returns null unless this page was opened with a handoff key.
void claimIncoming().then((handed) => {
  if (handed) void take(handed);
});
