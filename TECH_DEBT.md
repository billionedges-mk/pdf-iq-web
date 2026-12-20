# Tech debt

Known, deliberate, and deferred. Each item says what is owed and what unblocks it.

---

## App-side domain migration — deferred until pdf-iq.com is live

The website now uses `pdf-iq.com` and `support@pdf-iq.com` throughout. **The Android app has
deliberately not been touched.** Its privacy policy URL is registered in Play Console and in the
Data Safety declaration, and repointing it at a domain that does not yet resolve would break a
live compliance link — which is the failure this project has spent its time avoiding.

The published policy at `billionedges.com/pdfiq/privacy.html` stays authoritative for the app
until every item below is done.

| # | Change | Where | Needs a build? |
|---|--------|-------|----------------|
| 1 | Privacy policy URL → `https://pdf-iq.com/privacy` | Play Console → App content | no |
| 2 | Data safety deletion URL → `https://pdf-iq.com/privacy` | Play Console → Data safety | no |
| 3 | Privacy and terms links → new domain | App Settings screen | **yes** |
| 4 | Support email → `support@pdf-iq.com` | App Settings / contact action | **yes** |
| 5 | ~~Redirect `billionedges.com/pdfiq/*` → `pdf-iq.com/*`~~ **Done**, per-file not wildcard | billionedges VPS nginx | no |

**Ordering.** Item 5 first, so the old URL keeps resolving before anything points away from it.
Then 1 and 2, which are console-only. Items 3 and 4 need an APK, so they ride with **1.1**
rather than justifying a release of their own.

**Precondition for all five:** `pdf-iq.com/privacy` returns 200 in a browser, not just in DNS.

**MET since the domain went live, and ITEM 1 IS DONE** (CLAIMS 68 sweep plus a Play Console reading, 27 September
2026). Measured here: `https://pdf-iq.com/privacy` → 308 → `https://pdf-iq.com/privacy/` → 200, which is a 200 in
a browser; and `https://billionedges.com/pdfiq/privacy.html` → 301 → the same page, single hop. Read in the
Console by the owner: **the privacy policy URL is already `pdf-iq.com/privacy`**, not the billionedges one. So
item 1 was done at some point and never written down.

**Item 2 — the Data safety deletion URL — was not part of that reading and its state is unknown.** Do not infer it
from item 1: they are separate fields in separate Console sections, which is why the table lists them separately.

**The finding is the recording, not the work.** A done item that reads as outstanding costs the same as an
outstanding one every time someone plans around it, and it is worse than "met, not acted on" because nobody who
checks will find anything to do — they will check, find it done, and not write that down either. This is the third
state a sweep has to allow for: **done, undocumented, therefore outstanding forever**. See CLAIMS 68.

### Also waiting on the app, unrelated to the domain

- ~~**`billionedges.com/pdfiq/privacy.html` is a stale duplicate.**~~ Closed. The redirect is live and
  verified single-hop: `/pdfiq/privacy.html` → `/privacy/`, `/pdfiq/terms.html` → `/terms/`, anything
  else under `/pdfiq` → the homepage, `billionedges.com/` untouched. Each ends 200 and the
  destination serves the corrected policy.

  **This closes the wrong-pricing exposure without an APK.** The app still links to the old
  billionedges URL in code, but that URL now resolves to the corrected page, so items 3 and 4 of the
  table above are no longer urgent — they can ride with 1.1 as planned rather than forcing a release.

  The wildcard in item 5 as originally specified would have 404'd the Play Console URL: the two
  sites do not share a URL shape. See CLAIMS.md check 20.
- **Data Safety re-check, with the app owner.** The declarations the pricing change touches:
  Financial info / Purchase history should now be *not collected*, because purchases happen on the
  website and outside the app; any Google Play billing or RevenueCat recipient should go; OCR adds
  nothing, being on-device with no new data type. Everything else is unchanged.


- **Controls that render and cannot act.** Two were found on the website (see CLAIMS.md
  check 14) and the same shape has now been seen three times on the app side: `onSubscribe`,
  "Try smaller", and these. Worth a sweep of the app for offers whose precondition is
  already computed nearby, and for click targets with no listener bound.


- **Locked PDFs.** On the app side a password-protected file used to disable the Compress button
  with no explanation. The website's handling — detect structurally, prompt, accept **either** the
  user or the owner password, refuse rather than emit something corrupt — should be carried across.
  The owner-password case matters specifically: the first real locked file tested here carried a
  correct owner password and the website rejected it, so any app-side implementation that checks
  only the user password has the same defect waiting in it.

---

## Unverified claims on the website

These are stated carefully on the site precisely because they are not yet measured. Each one is
worded so that it stays true if the measurement comes back badly.

- **File size ceiling — measured and set at 60 MB.** `MAX_BYTES` in `src/lib/ui.ts`, down from a
  200 MB placeholder. Two costs, and only one is a reason to refuse a file.

  **Time is linear in image count and is not the ceiling's job.** With every image recompressed,
  as the tool really does (Chrome 148, 8 cores, 16 GB):

  | file | images | work | of which recompress |
  |------|--------|------|---------------------|
  | 10 MB | 6 | 1.3s | 1.1s |
  | 20 MB | 13 | 11.4s | 11.1s |
  | 30 MB | 19 | 22.8s | 22.4s |
  | 40 MB | 25 | 29.7s | 29.1s |

  About 1.17s per image here, 98% of the runtime. That work reports progress and checks for
  cancellation once per image, so it is a visible, stoppable operation rather than a hang. And the
  per-image cost varies by roughly **23x** between the two devices measured — an iPhone at about
  50ms against this desktop's 1170ms. A single byte limit cannot express "will finish in reasonable
  time" across that spread.

  **Memory is what the ceiling is for**, because its failure mode is the one the interface cannot
  rescue. Heap runs at four to six times the file. Past roughly 85 MB the collector thrashes and
  `save()` — one uninterruptible call, no progress, no cancel — went from 4.2s to 163.3s for 6%
  more data: three minutes of a live tab answering nothing. A crash is near 800 MB, and an iPhone
  completed 400 MB, so measuring for death would have justified *raising* this to 600 MB.

  60 MB is 29% below the collapse, measured on one strong desktop.

  **Worth revisiting: file size is a poor proxy for cost.** A 60 MB file with four large images is
  trivial; a 20 MB file with 500 small ones is not. The image count is known immediately after
  `analyse()`, before any work starts, so a cost estimate is available at the point the file is
  accepted. Not built — the byte ceiling is the memory backstop and the progress bar handles the
  rest — but it is the honest axis.

  **Corrections on the record.** The comment originally justifying 200 MB cited a probe file and
  README figures, neither of which existed (CLAIMS.md check 15). And this probe's first figures
  capped recompression at six images regardless of file size, so the heaviest stage did not scale;
  every stage timing taken before that cap was removed understated the work, and four runs were
  diagnosed against it (CLAIMS.md check 16).

  **Outstanding:** no phone figure yet with the cap removed. The iPhone's earlier flat ladder was
  the cap, not the device — decoding works there, and works fast.
- **Encrypted PDFs — resolved, with two gaps.** A real locked file first proved detection and the
  pdf.js route wrong; both were fixed against a generated RC4 40-bit fixture. That fixture was the
  only one, and it was the one case the code got right. `npm run verify:crypto` now runs RC4
  40/128, AES-128 and AES-256 R6 against MuPDF-written files (`tools/fixtures/crypto/`, from the app
  repo) with every output read back by MuPDF and pypdf. Its first run found AES-128 output silently corrupt,
  AES-256 unusable — three defects — and TECH_DEBT 27 in the app repo's list: restricted files
  stripped of their limits. All fixed 11 September 2026; CLAIMS 30. **Gaps:** AES-256 **R5**
  (deprecated Adobe extension level 3) is implemented and has no fixture. ~~And the *kept-limits copy* PASSWORD_RULE.md allows — open
  password removed, limits kept — is not written here.~~ **Closed 12 September 2026:**
  `src/pro/encrypt.ts` writes AES-256 V5 R6, and the Pro password page writes the kept-limits copy;
  the free tools still refuse that case, because they write unencrypted copies. `verify:password`
  covers it, with every output read by MuPDF and pypdf.
- **Merge shows a password field that does nothing.** `merge.html` carries the shared password
  form, and a locked file there raises an error with `password: true`, but `merge.ts` passes no
  password to `openPdf` and binds no submit handler — the other five PDF tools each do. Typing a
  password and pressing Unlock does nothing: CLAIMS 14's dead-control class. Found while fixing
  TECH_DEBT 27, left for its own change: Merge's tray needs a decision on how a locked file joins.
- **Recovering the readable pages of a damaged PDF.** The damaged-file error used to render
  "Continue with the N readable pages". Nothing was ever bound to that button, so it did
  nothing at all; the offer has been withdrawn rather than left as a lie. Salvaging the
  readable pages is a real feature and a reasonable one — it is simply not built. If it is
  built, `ToolError.action` now requires the handler alongside the label.
- **Hopping an image straight to Images to PDF.** The wrong-format error carried
  `action: isImage ? undefined : undefined`, a dead ternary where this was stubbed and
  abandoned. The body copy already points the reader at Images to PDF, and `handoff.ts`
  could carry the file across, so this is small if it is wanted.
- **CMYK, JPEG 2000, JBIG2 and CCITT images.** `judge()` in `src/lib/pdf-inspect.ts` detects and
  skips these with specific reasons. The *logic* is tested; it has never been run against a real
  file of any of those kinds.
- **OCR on real documents.** Measured at 95% mean confidence on clean synthetic type only. The
  "faxes and photocopies: good" and "handwriting: not attempted" claims on `/ocr` are untested
  against real faxes, photocopies or handwriting.
- **OCR resolution.** Held at 300 dpi. 150 and 200 dpi scored identically on the synthetic
  fixture, which proves nothing about small print on a fax. Do not lower it on that evidence.

---

## Test coverage

- **OCR free/Pro split.** Free OCR now gives the reader the text: on screen to read and copy, and
  downloadable as `.txt`. The searchable PDF — those words written back into the file as an
  invisible layer — is the Pro output, and Pro is not on sale. There is no control for it on the
  free screen, only a statement of what it is, because a control that cannot act is this project's
  most repeated defect (CLAIMS.md check 14).

  `src/lib/textlayer.ts` is therefore unreachable from the UI, deliberately, and its header says so
  in detail. `src/entries/ocr.ts` keeps `writeLayer()` uncalled for the same reason: it is the
  finished call site, and rewriting it later against a library nothing had run in months is the
  failure being avoided. **The round-trip test in `tools-selftest.ts` is the whole safety net** —
  it drives `textlayer.ts` directly rather than through the page, so it survives the feature being
  behind Pro. Deleting it as "covering an unused feature" would leave the Pro path unverified with
  nothing to say so.

  A page that already carries a text layer is now **read rather than recognised** — instant, and
  the document's own characters instead of a guess at a picture of them. That case used to be an
  amber warning ("running OCR anyway will add a second layer"), which was correct when the output
  was a layer and backwards once the output became text.
- **OCR is not in the automated pass.** `e2e-selftest.ts` drives the other six tools end to
  end; OCR is excluded because a run needs a 6–11 MB language model fetch and roughly ten
  seconds, which would make every local test run slow enough that people stop running it. It
  has been verified by hand (8 pages, 9.9s, 1.2s a page, 95% mean confidence) but nothing
  guards it against regression.

  Three ways to make it feasible, cheapest first:
  1. **A separate slow suite, run on demand.** `npm run selftest:slow`, not part of the default
     pass, run before a release rather than on every change. Least work, and it keeps the fast
     suite fast — the property that makes people actually run it.
  2. **Warm the model cache once.** tesseract.js caches the model in IndexedDB, so the fetch
     costs ten seconds on the first run of a browser profile and nothing afterwards. A suite
     that tolerates one slow first run is close to free thereafter, but it is fragile on CI,
     where the profile is fresh every time.
  3. **A smaller language.** The `tessdata_fast` variants are roughly 2 MB against 10 MB. That
     changes what is being tested, though — accuracy is the thing OCR is judged on, and testing
     a model we do not ship proves less than it appears to.

  Preference is (1) with (2) as a side effect. Do not do (3) without also measuring accuracy
  against the model that actually ships.

- **Safari on iPhone — walked and passed.** Four checks run on a real device: HEIC straight from
  the camera roll, Compress producing a genuine before/after, the footer readout clean, and Save
  opening the share sheet. Save was the one that would have made every tool useless on iPhone, and
  it works. The memory probe has since run there too, confirming `createImageBitmap` decodes our
  images fast (about 50ms each against this desktop's 1170ms).

  Still unrun: **desktop Safari and Firefox.** Lower risk than iOS was, and iOS was the one that
  mattered.

- **`/for-professionals` is a demand test, not a product.** $99 per user per year, nothing purchasable,
  and the button records an email and a free-text profession to a Cloudflare D1 table through a
  same-origin Pages Function. Of the four things the page describes, **redaction that removes rather
  than covers is not built and is the expensive one** — the page says so in those words rather than
  promising it and costing it later. Self-hosting, Bates numbering and seats-on-one-invoice are the
  other three; self-hosting is nearly free because the site is already static and proven working with
  its server off.

  Same-origin is not a preference: the CSP is `connect-src 'self'`, so a hosted form service is
  blocked by the browser, and using one would put a third party in the path of the only thing that
  ever leaves a visitor's device. No Turnstile for the same reason — it loads a third-party script on
  the one page where the footer readout matters most. Abuse is a honeypot, length caps and a unique
  index, with edge rate limiting left to a WAF rule.

  **The IP is deliberately not stored.** Cloudflare hands it to the Function on every request and the
  schema has no column for it; `tools/verify-interest.mjs` asserts both. `/privacy` describes the
  table in the same three terms, scoped explicitly to the website, because that page is the app's
  registered Play policy and an unscoped "we collect email addresses" would be out of step with the
  Data Safety declaration.

## Website operational

- **Share images carry no text.** The 1200x630 images are drawn straight to PNG by
  `tools/png.mjs`, a small encoder written for the purpose, because rasterising SVG in Node
  needs a native dependency and both the licence gate and the README's "27 packages, zero
  copyleft" argue against adding one for a decorative asset. Rasterising through the browser
  was tried and abandoned: the images come back at 53-85 KB each and the only route to disk
  is a tool result. A font rasteriser is the part that genuinely needs a library, so the
  images are the brand seam and the tool's own mark, and og:title and og:description carry
  the words. Five non-tool routes share the same wordless card. If a text renderer is ever
  worth a dependency, `tools/og-images.mjs` is where it goes.


- ~~**Cloudflare log retention.**~~ Closed. Observability is a separate Cloudflare product and is
  not enabled on this project, so nothing retains request logs. The privacy page's wording stands
  as written — there is no retention period to state because there is no retention.
- ~~**`support@pdf-iq.com` must exist.**~~ Closed. Created before the nameserver move and tested in
  both directions afterwards — which is also how the MX carry-across was confirmed, the one step in
  the DNS sequence that fails silently.
- ~~**`/app` store buttons are inert placeholders**, clearly labelled, because the app has no public
  Play listing yet. Replace with the real link when it is published.~~ **Wrong since the page was rewritten
  (found 25 September 2026): there are no store buttons on /app/.** There is a line saying there deliberately are
  none, which is a different thing and needs no replacing — when the listing exists, a link appears where that line
  is. The entry is struck rather than deleted because a record that described the page a version ago is how a
  replacement gets made for a placeholder nobody would have found.
- **Language models are committed to the repo** (~49 MB across six files). The alternative — a
  build-time fetch — makes the build depend on a third-party CDN staying up, which is a worse
  failure mode for a site whose whole argument is self-containment. Revisit only if repo size
  becomes a problem.

---

## Deliberate non-goals

Recorded so they are not repeatedly rediscovered as gaps.

- **No HEIC decoder.** Only Safari decodes HEIC. Shipping one costs megabytes on a page whose
  argument is that it loads fast. Detected by magic bytes and named specifically instead.
- **No Ghostscript / MuPDF / CoherentPDF.** All AGPL-3.0. WebAssembly is *conveyed* to the
  visitor's browser, which would put the whole site under source-disclosure obligations.
  `npm run licenses` fails the build if anything copyleft enters the tree.
- **No analytics on the website.** Not "anonymised analytics" — none. It is the only way the
  zero-requests readout can be honest.

## Web sign-in (Pro preview): what only a real preview can prove

`npm run verify:auth` covers what Node can show. Three things it cannot, all to be checked on the
preview deployment before Pro ships, and each stated as unverified until then:

- **The same account on both surfaces.** /privacy says a web sign-in reaches the same account as the
  Android app. That follows from the design — the same OAuth web client, the same Firebase project —
  and has not been observed. Check: sign in on the preview and in the app with one Google account and
  compare the Firebase uid (`localId` on the web, `FirebaseAuth.currentUser.uid` in the app).
- **Cloudflare honouring the account page's CSP.** `/account/*` detaches the site-wide policy
  (`! Content-Security-Policy`) and sets one that adds the two Google hosts to connect-src. Two CSP
  headers intersect rather than widen, so if the detach is not honoured, sign-in fails with the
  `unknown` kind ("the request did not reach Google"). Check the response headers on the preview.
- **The named App Check error.** App Check on Firebase Auth is monitoring, not enforced. The
  `app-check` kind matches any error that mentions App Check, because the real response to enforcement
  has never been seen. If it is ever enforced, confirm the wording that comes back is caught.

## Closed: the searchable layer's font is embedded (12 September 2026)

`src/lib/textlayer.ts` used to write the invisible layer with a Type0 / Identity-H font and no
font program. Readers extracted the words correctly, the glyphs were never drawn, and the page
rendered unchanged — but MuPDF warned `non-embedded font using identity encoding` on every file
this project wrote, and a preflight or PDF/A check would have refused a document people keep and
forward.

It now embeds `src/lib/glyphless-font.ts`: a TrueType font with one empty glyph, 364 bytes measured,
with every CID mapped to it through a /CIDToGIDMap stream of zeros. `npm run verify:pro-features`
was tightened first — no MuPDF warning is accepted at all, which failed against the old output —
and then asserts what replaced it: MuPDF lists the font as `ttf` with an xref of its own, both
readers still extract the words, and the page still renders pixel for pixel as it did.

## Passwords outside ASCII: UTF-8, but not SASLprep'd

AES-256 (V5) passwords are the UTF-8 encoding of the password, after SASLprep (PDF 32000-2,
7.6.4.3). `src/lib/decrypt.ts` and `src/pro/encrypt.ts` do the UTF-8 half and not SASLprep, so a
password differing only by Unicode normalisation or by the treatment of a non-breaking space may
be written here and rejected by a conforming reader, or the reverse. Every ASCII password is
unaffected. Latin-1 was used until 12 September 2026, which was wrong for every non-ASCII
password and invisible because every fixture is ASCII; MuPDF opening a file our own reader
refused is what exposed it.

**pypdf cannot be the second reader for this case.** pypdf 5.9.0 encodes a V5 password Latin-1,
so it refuses a correctly written file — including one MuPDF wrote with the same password.
`npm run verify:password` states that, and proves the file is right by handing pypdf the UTF-8
bytes the way it encodes them. If that check starts failing, pypdf has been fixed and the case
should require it like MuPDF.

## The scanner: three claims removed, to come back when it merges

The Android scanner is not built, and the site said it was in three places plus a meta
description: /app/'s opening paragraph ("scanning several pages in a row with the camera"), the
app feature list ("Multi-page camera scanning straight to PDF"), the homepage Android card
("camera scanning"), and /app/'s own description tag. All four now describe what the app does
today — photographing several pages in a row, each becoming a page — which is true and keeps the
multi-page part that was never in doubt.

**They come back when the scanner merges: after the closed test, before launch.** When it does,
it belongs on this site as a reason to install the app, alongside the share sheet and offline
working, and **never as a web feature** — a browser has no camera worth scanning with, and nobody
photographs a document at a desk.

**One sentence is left for the owner to decide.** `/privacy` says the app "does not request camera
permission: scanning hands the job to your existing camera app, which returns the picture". That
describes the scanner too, and that page is the one Play Console will point at, so it is not being
edited here. Proposed replacement, for review: *"It also does not request camera permission: taking
a photograph hands the job to your existing camera app, which returns the picture, and that needs
no permission of its own."*

## Wanted: OCR in more languages (requested 12 September 2026, not built)

`/ocr/` offers six, all Latin-script European: Dutch, English, French, German, Polish, Spanish
(`src/lib/langs.generated.ts`, generated by `tools/langs.mjs`). The request is coverage around the
twenty most-spoken languages, which means the scripts that are missing rather than more of the
same one.

Not started, and not a matter of adding rows to a list. What has to be worked out first:

- **Model size.** Each language model downloads once and is then cached for offline use, and the
  page states its size from a build-time measurement rather than a guess. Some of the missing
  languages have far larger models than any currently offered. Every figure the page prints stays
  measured; none is estimated to make a list longer.
- **Scripts that are not left-to-right Latin.** Arabic and Hebrew are right-to-left; Chinese,
  Japanese and Korean have their own segmentation, and Japanese can be vertical. The searchable-PDF
  writer places one invisible run per recognised word from its bounding box, which is an assumption
  about word-shaped text that these scripts break. It needs testing per script, with a reader that
  did not write the file, before any of them is offered.
- **What the page may claim.** Accuracy differs sharply by script and by scan quality. The page
  says nothing about accuracy today, and adding languages must not become the moment it starts.


## Merge's "larger than its inputs" message: its trigger has never been observed

`src/lib/size-report.ts` tells a person when a merged file is larger than the files they gave it.
The case was reported from the Android app's testing, where merging uses PdfBox. Here merging uses
pdf-lib, and on 40 files (the app's test corpus, the OCR and crypto fixtures, and font-heavy PDFs
generated for the purpose) every merged file came out 0–40% smaller than its inputs.

So the sentence is proven by `verify:size-claims` and by nothing else. No browser has shown it and
no person has read it in place, and a message whose trigger has never been seen is a message nobody
has seen. The guard stays because the comparison is correct to make whatever the engine. If a
real file ever produces it, walk the result screen with that file and record the file here.

## Limit, not defect: Images to PDF adds a container

A PDF holding one JPEG is about a kilobyte larger than the image data (948 bytes measured on three
JPEGs through pdf-lib with the save settings the page uses, not through the page itself, 12 September
2026). EXIF stripping, on by default, removes bytes too, so the net difference depends on the photo;
that part is not measured. The page says both in one sentence; there is nothing to fix.

## "Nothing is purchasable inside the app": a claim about the artefact, not the repo

/terms, /refunds, /privacy and /support say nothing can be bought inside the Android app. The app
repository does contain billing code (RevenueCat, a Play pricing catalogue, a paywall), so reading
the repo suggests the opposite. The claim is true of the shipped build because `BILLING_ENABLED`
gates both the UI and the SDK, the release artefact contains no Pro classes, and a dex gate with
presence controls proves it (owner, 13 September 2026, content review item 24).

The repo containing billing code and the artefact containing it are different claims, and the gate
is what makes the second checkable. When Pro ships, these four pages change in the same release
that turns the gate on. Until then, check the artefact rather than the source.

## Deliberately not used: the app backend's Firestore `tier` and `revenueCatWebhook`

The Android app's Firebase backend (app repo, `functions/src/index.ts`, region asia-south1) has
entitlement infrastructure that looks live and is not:

- a `tier` field (`free` | `pro`) on each user's Firestore record;
- `revenueCatWebhook`, which writes `tier` from RevenueCat events, with event-time ordering and a
  constant-time shared-secret check;
- `entitlement` and `usageSync` endpoints that return `isPro` from that field.

It was built for Play billing through RevenueCat, which `BILLING_ENABLED` keeps off in the shipped
app. Nothing server-side reads `tier` for a limit any more: summaries are ten a month for everyone.

**Pro bought on the web does not use it** (decided 13 September 2026). Paddle purchases are
recorded by a Cloudflare Pages Function in D1 (`functions/api/paddle/webhook.js`,
`functions/purchases-schema.sql`), and the entitlement both surfaces read is
`GET https://pdf-iq.com/api/entitlement`. The reasons:

- Paddle's five-second response deadline against a Firebase cold start;
- one repo owning checkout, webhook and refunds;
- no Google service-account key stored in Cloudflare.

So a Firestore record showing `tier: free` for someone who bought Pro on the web is correct, not a
bug. If Play billing is ever switched on, the two stores must be reconciled deliberately, not
discovered to disagree. Until then, treat the Firestore tier as dormant.

## What a Pro entitlement unlocks must be the same on both surfaces

A web purchase is meant to cover the Android app, and /pro/, /terms and /refunds say it will. **Today it does not**
(see "The purchase page says web tools only" below). The entitlement token from
`GET /api/entitlement` says only `pro: true` for a uid; each surface decides what that unlocks. So
the two feature lists must be kept in agreement deliberately.

~~**The app cannot honour a web purchase yet** (app session, 13 September 2026). `BILLING_ENABLED`
does two jobs there: it compiles the Pro features in, and it turns on the Play purchase path. A
Paddle buyer needs the first and must never get the second. The flag has to be split before the app
reads this entitlement.~~ **Done, and proved on production 27 September 2026.** A signature mismatch
forced a clean install: Pro was bought on pdf-iq.com with a real card, the sideload uninstalled, and
vc20 installed **from Play** — a Play-signed build — and Pro was there. The two feature lists still
have to be kept in agreement deliberately, which is why this section stays.

**What this does not unblock.** The website's "it does not unlock anything in the Android app" is
now stale about the mechanism and still correct for a member of the public, who cannot install that
build: Play production access was refused on 25 September 2026 and the track opens roughly
9 October. The flip's condition is unchanged and is stated once, in `docs/sale-go-live.md` §4 —
**the app publicly listed on Play** — because the trigger is an event a buyer can act on, not a
capability, and not a release number: vc18 became vc20 became vc25 while the event stayed put. See
the same file for why that distinction saved the trigger when the reason underneath it changed.

## Paddle's checkout frame talks to hosts this site's policy cannot govern

Measured with `npm run measure:paddle` on the Preview deployment f3c2dbf with the real sandbox token
(13 September 2026), through opening the checkout, before any payment. Arrival alone: nothing third-party.
After pressing Pay, Paddle.js loaded from cdn.paddle.com and opened its checkout frame (sandbox-buy.paddle.com),
and inside that frame:

- **Stripe:** js.stripe.com/v3, a frame from m.stripe.network, and m.stripe.com, which sets a cookie `m` on
  m.stripe.com lasting about 13 months (httpOnly). Stripe's frame also writes sessionStorage keys `_ab`,
  `_mf`, `1` and `id`.
- **Localize** (global.localizecdn.com), Paddle's translation service: a tl.gif image request plus XHRs, and
  localStorage keys in Paddle's frame including `ljs-visits` and `ljs-cache`.
- **Sentry** (o522631.ingest.sentry.io): five envelopes.
- **Google Fonts:** fonts.googleapis.com and fonts.gstatic.com.
- **Paddle's own analytics and checkout events:** sandbox-checkout-analytics.paddle.com, and pings to
  sandbox-checkout-service.paddle.com.
- **Cloudflare bot management:** a `__cf_bm` cookie on .paddle.com, about 30 minutes.

None of this is governed by /pro/buy/'s policy. It belongs to Paddle's frame, and once the frame is
allowed our policy has no say over what it loads. /privacy's wording for the purchase page has to
describe this from the measurement. The standing rule against anything needing a cookie or consent banner
needs a decision on the Stripe `m` and `__cf_bm` cookies, which arrive only after someone presses Pay.

Paddle.js 2.9.7 also injects Retain analytics (public.profitwell.com) outside sandbox. /pro/buy/
pre-sets the loader's own skip check and leaves that host out of its policy. Only a production
measurement can confirm both hold, so measure again on the day the sale opens.

## Limit, accepted: Unlock from Batch loses the chosen files (13 September 2026)

Unlock carries the open file to the checkout and back through the IndexedDB handoff (src/lib/handoff.ts), which
holds one file per key. Batch works on many, so Unlock from /batch/ returns to an empty page. The prompt says so
before the button: "These files do not come with you to the checkout: after paying, you come back here and choose
them again." (src/pro/gate.ts, `manyFiles`).

Accepted by the owner for now: carrying many files is a bigger change to the store and to /privacy than it is worth
before Pro sells. **Revisit when Pro is selling.** Someone who batches twenty files and has to choose them again
after paying will say so, and that complaint is the signal. The likely shape: one row per file under a shared
Unlock key, with the same ten-minute limit and pick-up-and-delete, and a /privacy sentence saying so.

## The purchase page says "web tools only" until the app honours a web purchase (13 September 2026)

$14.99 covering both the website and the Android app was the pitch. Today the pages say a purchase covers one surface.
That was written because the app could not honour a web purchase; it can, as of 27 September 2026 (see "What a Pro
entitlement unlocks must be the same on both surfaces" above). **The sentences stay anyway, for a different reason
than the one that put them there:** a buyer today cannot install the build that honours their purchase, because Play
production access was refused on 25 September. The condition has not moved and is stated once, in
`docs/sale-go-live.md` §4. /pro/buy/ said "covering both the web tools and the Android
app", on the page where someone hands over money, and "covers the app" is a material part of what they think they are
buying. The owner pulled it the same day.

**Now:** the pages that define the purchase say what it covers today (`PRO.coversToday` in tools/site.mjs):
- /pro/buy/: "$14.99 once, for Pro in the web tools on this site. It does not unlock anything in the Android app."
  (verify:sale-build checks it and that the page no longer carries `PRO.covers`).
- /terms: "It covers Pro in the web tools on this site. It does not unlock anything in the Android app." and "Buying
  happens on this website rather than inside the Android app." (production, 8b9273a; /terms is linked from the checkout).
- /refunds: "A Pro purchase is a one-time unlock covering Pro in the web tools on this site; it does not unlock anything
  in the Android app. A refund removes it from this website." (production, 8b9273a).
- The old phrases from /terms and /refunds are in tools/retired-claims.mjs, so verify:retired refuses them.

**Unblocks when:** the app is publicly listed on Play. **The change itself is recorded once, in `docs/sale-go-live.md` §4** — the
inventory, the wording each sentence becomes, the retired-claims deletions, and `npm run verify:purchase-scope`, which
refuses a flip that leaves any of them behind. It is not restated here: this entry held its own trigger ("tested on a
device") and its own count ("all six places"), both of which had drifted from the go-live doc's, and two records of one
deferral is how a stale condition survives (owner, 20 September 2026).

What belongs here is why the entry exists: /app/ was in neither list until the stage 5 sweep found it on 17 September
2026, because it took the wording through `{{proCovers}}` and nobody searched the token's uses; and the account screen
was in neither until 20 September, because its copy is TypeScript. Both were found by searching, and a list has now
been wrong about this claim twice. Restore a token for `PRO.covers` if one is wanted — it was removed so it could not
be reused unlisted. Production still carries `covers` on /pro/, the homepage and /app/ until the redesign release.

## Split: the "Where to split" choices appear only after every thumbnail has rendered (found 16 September 2026)

**What it is.** `src/entries/split.ts` switches to the options view (`shell.show('selected')`, line 85), then awaits
`grid.load()` — rendering every page thumbnail — and only then calls `renderModes()` (line 88). Until the thumbnails are
done, the "Where to split" fieldset is empty: no Extract a page range, no Split every N pages, no bookmarks choice.

**How it showed up.** `src/test/e2e-selftest.ts`, "Split — every-N produces parts whose pages add up", counts the mode
buttons as soon as the view appears and fails "two modes offered (no bookmarks in this file)", because it counts zero.
It fails on production code (8b9273a) and after the ASCII85 change alike. Measured in an off-screen frame set up as the
harness sets it up, on the same 11-page text file: the options view was showing at 22 ms with 0 mode buttons, and the 2
buttons arrived at 54 ms. The test reads the count at the moment the view appears. So the test is racing, but the race is
a real gap: on a long document a person sees the options with no choices in them for as long as the thumbnails take.

**Fixed 17 September 2026.** `renderModes()` and `recompute()` now run before the view is shown and before `grid.load()`;
`recompute()` runs again after the grid, to mark the cells. The e2e case failed on the old order (0 buttons, recorded above)
and passes on the new one (169 checks, 0 failed). The test was deliberately left reading the count the moment the view
appears: waiting for the buttons would have passed on the broken order too. Rotate and Reorder load the grid the same way,
but every control they offer acts on the grid's cells, so nothing is shown before it can work; left as they are.
## Two /refunds sentences waiting on a real purchase (17 September 2026)

/refunds told people two things nobody here has seen:

1. **"use the receipt Paddle emailed you — it links to their buyer portal, where you can request a refund directly."**
   Walk A reached Paddle's confirmation on 13 September, but the receipt email itself was never opened, and this repo
   has no Paddle API key to read a transaction's receipt with. **Rewritten** to say only what we control (write to
   support, quote the reference). Restore a description of the receipt when a sandbox receipt has been read, and say
   what it actually links to.
2. **"Paddle is the name on your card statement."** The descriptor is set in Paddle's account and is only visible on a
   real charge. **Rewritten** to "the charge on your statement comes from Paddle rather than from pdf-iq", with the
   exact name left open. Name it after the first live purchase.

A refunds page is read by someone who is already unhappy; an instruction on it that turns out to be wrong makes that
worse (owner, 17 September 2026). Both sentences are live on production, so both were softened there rather than only in
the sale draft.

**Unblocks when:** the first live purchase has been made and its receipt email opened — one event answers both, since
the receipt shows the buyer portal link and the statement descriptor is on the same charge. Until then neither
sentence can be written from anything but a guess, and the softened wording is correct rather than temporary.

**The descriptor is CLOSED, 27 September 2026, measured on a card.** `PADDLE.NET* BILLIONEDG`, read off a real
statement rather than off Paddle's description of its own charge: **invoice 48239-10001**,
`txn_01m3a5ws3rp5v75nk9qey9zjgj`, bought 24 September, India at 18% — $12.70 + $2.29 — refunded in full to the
same card with the $2.29 included. The same transaction is the one in docs/sale-go-live.md's "revocation path,
proven on production" timeline: granted 17:04:30, refund requested 17:22, revoked 17:25:17. /refunds says it plainly
now and /support already did.

*(This passage said 48239-10002 until 1 October 2026. That is the second purchase of the same day, 24 September
2026 at 17:53 UTC, Abu Dhabi at 5%, whose tax is $0.71; quoting its number beside $2.29 named one purchase by the
other's invoice. Corrected against the
rate table below and against docs/sale-go-live.md, which had carried "invoice 48239-10001, India, 18%, tax $2.29"
since the day it happened — the right answer was in the repo the whole time, two files away.)* **Two further claims came with it and neither
was on this list**, because both had been written as flat sentences that happened to be true and were never marked
as waiting: that a refund reaches the buyer's card at all rather than only Paddle's ledger, and that it returns the
whole amount. Both are measured on the same charge.

**The receipt sentence is not closed**, and it is the one this entry was originally about. A live invoice exists
and is in hand; what it *links to* has still not been read, so /refunds' description of paddle.net as the route
for a problem with a charge is still written from the sandbox invoice of 17 September. One glance answers it —
see docs/sale-go-live.md, step 7, item 2.

**The shape worth keeping.** This entry listed two sentences as waiting and three were. The two it missed read as
finished prose — plain, present tense, no hedge — and nothing distinguished "true and checked" from "true and
assumed" at the point a reader meets them. The sandbox provenance was in an HTML comment beside each, which is the
right place for it and is not a list anyone can sweep. **A claim is not marked as unverified by being unverified.**

**And the compound condition is the thing to notice.** "A live purchase has been made" was *also* true on
24 September, when the measurement tool charged a real card — and it did not unblock this, because that receipt went
to `pdfiq-sandbox-measure@example.com`, an address that does not exist (docs/sale-go-live.md, "The measurement that
charged a real card"). Anyone checking only the first clause would have read this as met three days ago and gone
looking for an email nobody could open. **A condition with two clauses that fire on different schedules reads as
met when the cheaper one fires**, and the fact that saves it here — the address did not exist — is recorded in a
different file from the condition. The statement descriptor alone has been answerable since the 24th: it is on that
charge, and needs no email at all.

## Two proposals waiting on the owner, not on work (20 September 2026)

Both are drafted and neither is applied. They are here because a proposal that lives only in a conversation is
indistinguishable from one nobody made, and the session that drafted it is the session that forgets.

1. **/refunds and an account with more than one purchase.** A uid can hold several granted rows — one did, on 18
   September, when a refunded buyer paid twice more — and `findEntitlement` resolves "any granted", so refunding one
   of two leaves Pro owned. That is correct (they paid twice), and /refunds says nothing about it. The proposed
   sentence: if you bought Pro more than once, refunding one purchase leaves the others, and Pro stays until every one
   is refunded. **Unblocks when:** the owner says whether this belongs on /refunds at all — it describes a state no
   real buyer has reached yet, and a refunds page carrying a paragraph about an unusual case can read as a page
   looking for reasons not to refund.

2. **/privacy, from a peer session:** that the size bands cover every tool rather than only the ones named, and that
   error reports describe the file's shape rather than its content. **Unblocks when:** the owner says apply. /privacy
   is the Play policy — proposed, never applied unasked — and a peer session's approval is not the owner's.

## ~~The price is tax-inclusive except in the US and Canada~~ — true of sandbox only, corrected 20 September 2026

**The production price behaves differently, and the sandbox table below describes a system nobody will buy from.**
Measured against the live price `pri_01m2bsgrhqggk3rmrzvefhcgb9` on 20 September 2026, one unit, through Paddle's own
price preview with the live client token:

| Place | Total | Subtotal | Tax | Rate |
|---|---|---|---|---|
| United Arab Emirates | $14.99 | $14.28 | $0.71 | 5% |
| Germany | $14.99 | $12.60 | $2.39 | 19% |
| United Kingdom | $14.99 | $12.49 | $2.50 | 20% |
| India | $14.99 | $12.70 | $2.29 | 18% |
| Australia | $14.99 | $13.63 | $1.36 | 10% |
| Japan | $14.99 | $13.63 | $1.36 | 10% |
| United States, New York | $14.99 | $13.77 | $1.22 | 8.875% |
| United States, Texas | $14.99 | $13.85 | $1.14 | 8.25% |
| United States, California | $14.99 | $14.99 | $0.00 | 0% |
| Canada, Ontario | $14.99 | $13.27 | $1.72 | 13% |

**$14.99 is the total everywhere, including the US and Canada.** Sandbox put New York at $16.32, Texas at $16.23 and
Ontario at $16.94 — tax added on top. Production absorbs it: the same tax rates, taken out of the price rather than
added to it.

The difference is a Paddle account setting ("sales tax inclusive", set on the live account and recorded in
docs/sale-go-live.md), not something about those jurisdictions. That cuts both ways: the claim "$14.99 is the total" is
about a configuration rather than about ten samples, which is what makes it safe to state generally — and it stops
being true the moment somebody changes that setting, with no build able to notice (CLAIMS 52).

**What this costs us:** the sentence written from the sandbox table — "In the United States and Canada, sales tax is
added at the checkout, which shows the total before you pay" — is false on production. It is on /pro/ (both states),
/app/ (not selling), /pro/buy/ and /terms (not selling), and `tools/verify-price-offers.mjs` asserts its literal
wording, so the check enforces the false sentence. CLAIMS 56 is the general form.

## The sandbox table this replaced (measured 17 September 2026)

Paddle's own price preview, run against the sandbox price `pri_01m2cv2xegy64zmhtxrbk0b1bf` with the checkout's public
client token, for one unit:

| Buyer | Subtotal | Tax | Total |
|---|---|---|---|
| United Arab Emirates (the walk-A invoice) | $14.28 | $0.71 (5%) | **$14.99** |
| Germany | $12.60 | $2.39 (19%) | **$14.99** |
| United Kingdom | $12.49 | $2.50 (20%) | **$14.99** |
| India | $12.70 | $2.29 (18%) | **$14.99** |
| Australia, Japan | $13.63 | $1.36 (10%) | **$14.99** |
| United States, New York | $14.99 | $1.33 (8.875%) | **$16.32** |
| United States, Texas | $14.99 | $1.24 (8.25%) | **$16.23** |
| United States, California and Florida | $14.99 | $0.00 | **$14.99** |
| Canada, Ontario | $14.99 | $1.95 (13%) | **$16.94** |

So the price setting is tax-inclusive, and Paddle adds US and Canadian sales tax on top of it regardless. "$14.99" is
the total everywhere except the US states and Canadian provinces that tax digital goods, where the buyer pays more than
the figure on the page. /pro/ and /app/ now say so beside the price; /pro/buy/ says it on the purchase page.

**Two things this does not prove.** It is the *sandbox* price, not the production one, which does not exist yet: check
the same way once it does. And the rates are Paddle's on the day, not a promise about any particular state.


## Answered from a sandbox refund (18 September 2026)

The owner refunded a sandbox purchase (txn_01m2rhj8g5xqvfg8hza15b30tv, "Accidental purchase", full $14.99) and the
refund screen showed: amount paid $14.99, tax withheld -$0.71, Paddle fee -$1.25, net -$13.03 to us. So **the buyer gets
the whole $14.99 back, VAT included**: the tax comes off our side and Paddle keeps the original transaction fee.
/refunds now says "A refund returns the full amount you paid, the tax included."

Sandbox, not a live charge. docs/sale-go-live.md keeps the instruction to read the first real refund the same way.

**The same refund exposed a defect: it did not revoke Pro.** See the entry below.

## ~~A sandbox refund did not revoke Pro~~ — closed 18 September 2026, walked end to end

**What happened.** The owner refunded txn_01m2rhj8g5xqvfg8hza15b30tv in full; Paddle showed "Full refund requested —
$14.99 — Complete". The Android session then called `GET /api/entitlement` on the sandbox Preview twice afterwards
(tokens issued 13:35:46Z and 13:38:16Z) and got `pro:true` both times, so the D1 row was still `granted`.

**Why, from Paddle's notification log** (ntf_01m2tbxq29t6aq3dsybpda6e4m, delivered once, answered 200 with
`{"applied": false, "reason": "partial-refund"}`): the payload carried `data.type "partial"`, `data.items[0].type "full"`,
`items[0].amount "1499"`, `totals { fee 125, tax 71, total 1499, earnings 1303 }`. Paddle calls the adjustment partial
because it adjusts part of the transaction; the item is refunded in full. `server/paddle.js` read `data.type`, so a full
refund of the only thing we sell was filed as partial: ignored, 200, no revocation, nothing recorded as wrong. Every
fixture we had set `type: 'full'` on the adjustment — a combination Paddle never sends for this product (CLAIMS 51).

**The fix.** Only an explicitly `partial` refund keeps Pro now; anything else approved takes it away, and the type that
was seen goes into the decision's reason. The webhook log line also carries the adjustment's `action`, `status` and
`type`, so a refund that changes nothing says which field decided. Three new cases in `verify:paddle` (no type, an
unknown type, a differently-cased type) fail on the old rule and pass on the new one.

**Closed on the real event.** A second sandbox purchase (txn_01m2te5r5vs7pyrk5368ewv86j) was refunded in full;
Paddle approved it about four minutes later and `ntf_01m2tes8b66s3cq5y14qp57k5b` answered
`{"applied": true, "reason": "revoked"}` on first delivery. The first D1 read looked "still granted" because it was
taken four minutes before the approval, not because anything was wrong: **requested and approved are two events with a
gap, and only the approved one revokes**. docs/sale-go-live.md now walks a refund with that gap named, so the next
person does not debug the window.

**Left as it is:** the first transaction's row (txn_01m2rhj8g5xqvfg8hza15b30tv) is still `granted` with the
`transaction.completed` event as its last. Nothing depends on it, and a row edited by hand would be the only row here
no event explains.

**What this repo still cannot check for itself**, since it holds no Cloudflare credentials:
1. Was the adjustment event delivered at all? The Preview's logs carry `{"event":"paddle-webhook", ...}` per delivery.
2. What did that delivery decide? With the fix deployed, the same line now names action, status and type.
3. The row itself: `SELECT transaction_id, status, changed_at, last_event_id FROM purchases WHERE transaction_id = 'txn_01m2rhj8g5xqvfg8hza15b30tv';`

If the event was never delivered, the code was never the problem: check that the Paddle sandbox notification
destination subscribes to `adjustment.created` and `adjustment.updated`, not only `transaction.completed`.

## The /app/ screenshots stale with every app release (27 September 2026)

/app/ carried two images until 27 September 2026: a home screen and a share sheet. It carries six now — a
five-screen switcher in the hero (Home, Compress, Compressed, Read a scan, Photos to PDF) plus the share sheet.

*(This paragraph said "four, and a fifth is expected" for a day, because Home arrived an hour after it was written
and the correction was appended below instead of applied here. An entry about things going stale, going stale in
its own first sentence. CLAIMS 70.)*

**The cadence, priced before it is discovered rather than after.** Every app release can stale every one of them.
The launcher and header mark changed on 26 September and these captures were taken about eight hours before that,
so the three now in the hero already predate the current mark. The crop removes the system taskbar, which is where
the launcher icon appeared, and none of the three chosen screens shows the header mark — but that is luck rather
than a rule, and the Home capture does show it. Anything that changes the app's chrome, type, wording or palette
invalidates the set.

**What that means in practice:** re-capturing is part of shipping an app release that changes the UI, not something
to remember afterwards. Five captures, one pass on the device, one uniform crop: **source rows 68..908, then
box-averaged to 720 wide**, giving 720x420 panels that switch without moving the page. 68 is below the status bar
and takes the clock and any notification glyphs with it; 908 is above the first thing any of the five screens cuts
through — it moved down from 930 because Home's "SENDS TEXT TO OUR AI" label sat exactly on that line.

**Ask for the frames uncropped** and do the cropping here (CLAIMS 67). Home arrived with its taskbar already
trimmed, at 1440x2220 rather than 2304, which is why the row numbers have to be checked against each frame rather
than applied blind — a frame trimmed from the bottom leaves the top bound alone, but nothing guarantees that.

**Accepted deliberately** (owner, 27 September 2026): "yes, deliberately, with two conditions. The switcher ships
with however many good screenshots exist, not five slots waiting to be filled. Four now, five when the fifth is
worth taking. An empty state is worse than a shorter list. And it goes in TECH_DEBT with its cadence stated."

It ships with five: Home, Compress, Compressed, Read a scan, Photos to PDF. Read a scan was held for a few hours
on 27 September while its full frame was read as carrying a contradiction — see `docs/sale-go-live.md` §4 and
CLAIMS 67 — and shipped once the published crop was measured rather than assumed.

**Four of the five are the 26 September pass and do not carry the new mark.** Only Home was taken on a build that
has it, and it is the only one of the five whose app bar shows a mark at all, so the set is not visibly mixed. That
is luck rather than design: the four that predate the mark simply do not show an app bar with a mark in it.

**The recapture was dropped** (owner, 28 September 2026). So there is no pass pending and nothing is waiting on the
device. The cadence above stands as the recipe for whenever one is wanted — not as work outstanding, and not as a
thing anyone should expect to arrive. **If a release changes the app's chrome, type, wording or palette, the set
becomes wrong at that moment and the decision to recapture is a fresh one**; nothing here will raise it.

## lastmod hashes the page source, not what the page says (20 December 2026)

`contentSha()` in `tools/build.mjs` hashes `src/pages/<slug>.html`. That is a proxy for "the page said something
different", and it is wrong in both directions:

- **Content changes while the source does not, and the date stays put.** A page whose visible text arrives through a
  token or a generated block (the homepage grid, the footer, /pro/'s feature sections, the Pro panel) can change
  completely without its source file moving. CLAIMS 72 accepted this as a conservative limit on 5 October, and
  it first bit a change a reader would see on 16 November, when the homepage's Android card changed and its
  lastmod did not.
- **The source changes while the content does not, and the date moves.** On 20 December the trading name on
  /privacy became `{{traderName}}`. The built page is byte-identical in both build states — checked with a full
  `diff -r` of 285 free-build files and 311 selling-build files — and the hash still moved. /privacy's date is
  held at 2026-09-26 by hand, with a `pinned` field in `src/sitemap-dates.json` saying why. That pin exists only
  because of this defect.

**The fix is to hash what the page says, and the obvious version of it has already failed once.** Hashing the
built page is what shipped first, and CLAIMS 72 is the record of it: production is a selling build, the hashes
were computed in a free build, every page differed, and every page got the deploy date. The two states are not
close. At `83e9b0e`, `diff -rq` between the free and selling builds reports 90 differing files and
directories. The 311-identical figure above is before-versus-after *within* one state, not across states, and
must not be read as evidence that the states agree.

So any version of this has to give one hash whatever state is building. Candidates, none tried:

1. **Hash a fixed reference rendering.** Render each page in one named state for hashing only, whatever the
   deploy is building. That costs a second render per page, and the state chosen has to be the one whose content
   matters, which for a selling site is the selling state.
2. **Hash `<main>` with the state-dependent blocks removed.** That is close to the 5 October attempt, plus
   stripping `SALE`/`NOSALE`/`PRO` blocks and the tokens that vary by state. It is exact only while every
   state-dependent part is marked, and an unmarked one reproduces CLAIMS 72.
3. **Hash the source after token substitution, before state blocks are resolved.** That catches token-carried
   changes like the trader name, but not generated blocks like the homepage grid or the Pro sections.

**Acceptance, whichever is chosen:**

- Building the free and the selling state at one commit gives every page the same hash.
- The /privacy token swap holds its date with the pin deleted.
- A change that reaches a page only through generated content moves that page's date. The homepage card from
  16 November is the test case.
- The first deploy after the change does not move any date that the content did not. Watch for this one:
  changing the basis changes every stored hash, so the stored hashes need re-seeding to the new basis in the
  same commit, keeping their dates, or every page gets the deploy date.

**When it lands, delete every `pinned` field** in `src/sitemap-dates.json`. Today that is one, /privacy. The
date should then hold by itself, and that is the check that the pin was right.
