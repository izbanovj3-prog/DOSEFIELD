/**
 * English strings of the site — exactly the text the site showed before stage 2 (ARCHITECTURE.md
 * §10): the English mode must look and read as it did. Same key set as ./ru.ts.
 * Keys ending in `.html` are markup authored here (inline <code>, <em>, links), used through
 * `data-i18n-html`; every other value is plain text.
 */
export const EN: Record<string, string> = {
  // ---- common: masthead, navigation, footer, toggles ---------------------------------------
  'common.lang.code': 'EN',
  'common.lang.switch': 'Switch to English',
  'common.theme.toDark': 'Dark',
  'common.theme.toLight': 'Light',
  'common.theme.toDarkTitle': 'Switch to the dark panel (dim room)',
  'common.theme.toLightTitle': 'Switch back to the light panel (projector, print, daylight)',
  'common.nav.dosimeter': '← Dosimeter',
  'common.nav.methods': 'Methods & Limitations',
  'common.nav.evidence': 'Evidence',
  'common.colophon':
    'Compared with NIST PSTAR stopping-power tables and NASA MSL/RAD measurements · deterministic 1D CSDA · fragmentation approximated (not a substitute for HZETRN).',
  'common.paper.html':
    'Paper: <a href="https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7202101" target="_blank" rel="noopener">SSRN</a> · Code archive: <a href="https://doi.org/10.5281/zenodo.23433384" target="_blank" rel="noopener">Zenodo DOI 10.5281/zenodo.23433384</a>',
  'common.provenance.html':
    'Live build: commit <a href="{repo}/commit/{commit}" target="_blank" rel="noopener">{commit}</a> · {passing}/{total} tests passing · verified {date}',

  // ---- units and material names (shared by the calculator's text and charts) ----------------
  'unit.gcm2': 'g/cm²',
  'unit.mSvDay': 'mSv/day',
  'unit.mGyDay': 'mGy/day',
  'unit.Sv': 'Sv',
  'unit.days': 'days',
  'mat.aluminum': 'Aluminium',
  'mat.polyethylene': 'Polyethylene',
  'mat.water': 'Water',
  'mat.hydrogen': 'Hydrogen',
  'mat.methane': 'Methane',
  'mat.hydrogen.long': 'Hydrogen (liquid density; gas-phase I and δ)',
  'mat.sym.polyethylene': 'PE',
  'preset.mars-cruise': 'Mars Cruise',
  'preset.lunar-gateway': 'Lunar Gateway',
  'preset.artemis-transit': 'Artemis Transit',
  'preset.custom': 'Custom',

  // ---- index.html: static markup ------------------------------------------------------------
  'index.title': 'DOSEFIELD · Deep-Space Dosimeter',
  'index.meta.description':
    'Scientifically-honest 1D deep-space radiation dose & shielding model — GCR ion spectra to dose-equivalent behind spacecraft shielding, compared with NIST PSTAR and NASA MSL/RAD.',
  'index.skip': 'Skip to the calculator',
  'index.subtitle': '1D deep-space radiation dose & shielding model · GCR → dose-equivalent',
  'index.status.init': 'INIT',
  'index.strip.aria': 'Standing readings',
  'index.strip.default': 'Default: the “Custom” scenario (Al 10 g/cm², W = 0, 360 days)',
  'index.strip.heroPending': 'Computing the dose of the default scenario…',
  'index.strip.nist': 'Stopping power vs NIST PSTAR (≥10 MeV)',
  'index.strip.rad': 'Cruise dose-equivalent vs NASA MSL/RAD',
  'index.context.strip': 'real 2011–2012 conditions; the main readout by default is the worst case',
  'index.scope.html':
    'Deterministic 1-D, straight-ahead; uniform shield in every direction · stopping power within <span class="hero-num" id="heroNist">—</span> of NIST PSTAR (≥10&nbsp;MeV) · integral cruise dose within ~2× of MSL/RAD · primaries + simplified Bradt–Peters fragmentation, no transport of secondary particles made in the shield — <a class="scope-link" href="./methods.html#limitations">full methods &amp; limitations</a>; not a substitute for HZETRN / OLTARIS.',
  'index.brief.summary': 'What this instrument computes',
  'index.brief.html':
    '<span translate="no">DOSEFIELD</span> turns galactic-cosmic-ray ion spectra into absorbed dose and dose-equivalent behind spacecraft shielding, built from published, cited physics — Bethe–Bloch stopping power, ICRP-60 quality factors, a cited GCR model. Every constant is sourced and cited, nothing is tuned to the answer, and the result is compared with NASA’s MSL/RAD Mars-cruise measurement.',
  'index.presets.aria': 'Mission presets',
  'index.presets.title': 'Mission preset',
  'index.copyLink': 'Copy link',
  'index.copyLink.title': 'Copy a shareable link to this exact configuration',
  'index.copied': 'Copied ✓',
  'index.presets.note': 'illustrative configs — not spacecraft specs',
  'index.controls.aria': 'Mission configuration',
  'index.controls.h2': 'Mission Configuration',
  'index.geom.aria':
    'Model geometry schematic: an isotropic galactic-cosmic-ray field crosses the same areal density of shield from every direction and deposits dose in a thin water target.',
  'index.geom.caption':
    'Schematic. Straight-ahead transport through the same areal density in every direction (uniform shell) — not a 3-D field calculation.',
  'index.geom.gcr': 'GCR',
  'index.geom.target': 'TARGET',
  'index.layers.label': 'Shielding configuration',
  'index.layers.single': 'Single layer',
  'index.layers.double': 'Two layers',
  'index.layer1.label': 'Layer 1 · structural',
  'index.layer1.aria': 'Layer 1 material',
  'index.layer1.slider.aria': 'Layer 1 areal density, grams per square centimetre',
  'index.layer2.label': 'Layer 2 · inner lining',
  'index.layer2.aria': 'Layer 2 material',
  'index.layer2.slider.aria': 'Layer 2 areal density, grams per square centimetre',
  'index.areal': 'Areal density',
  'index.arealTotal': 'Total areal density',
  'index.w.label': 'Solar modulation',
  'index.w.aria':
    'Solar modulation W (Matthiä 2013), 0 = solar minimum with worst-case GCR, 130 = strong solar maximum',
  'index.w.endMin': 'W = 0 · worst GCR (solar min)',
  'index.w.endMax': 'W = 130 · solar max',
  'index.mode.label': 'Nuclear model',
  'index.mode.primaries': 'Primaries only',
  'index.mode.fragmentation': '+ Fragmentation',
  'index.duration.label': 'Mission duration',
  'index.duration.aria': 'Mission duration, days',
  'index.foot.primaries': 'Free space, primaries only (no nuclear fragmentation). GCR: Matthiä 2013 (BON fit). Q: ICRP-60. Tissue: water.',
  'index.foot.fragmentation':
    'Free space, with simplified nuclear fragmentation (Bradt–Peters; charged fragments only — no secondary neutrons, not HZETRN). GCR: Matthiä 2013. Q: ICRP-60. Tissue: water.',
  'index.foot.initial': 'Free space, primaries only. GCR: Matthiä 2013 (BON fit). Q: ICRP-60. Tissue: water.',
  'index.foot.twoLayer':
    ' · Two-layer stack — same CSDA engine, but unvalidated beyond the single-layer limit (no NASA layered measurement).',
  'index.readout.h2': 'Dose-Equivalent (behind shield)',
  'index.context.readout':
    'By default the main readout is the worst case (solar minimum, W = 0; Al\u00a010\u00a0g/\u2060cm²). The RAD comparison uses the real 2011–2012 conditions (a more active Sun, thicker shielding), so the dose in “Validation Suite” is lower.',
  'index.quantity.html':
    'Dose equivalent <em>H</em> · ICRP-60 <em>Q(L)</em> on unrestricted LET in water · thin water target, no self-shielding. <strong>Not</strong> effective dose <em>E</em> — that needs organ-level tissue weighting this model does not do.',
  'index.metric.absorbed': 'Absorbed dose',
  'index.metric.quality': 'Mean quality ⟨Q⟩',
  'index.metric.total': 'Mission total',
  'index.career.head': 'NASA career limit · 600 mSv',
  'index.career.caveat.html':
    'The NASA-STD-3001 career limit is set in effective dose <em>E</em>; this bar plots dose equivalent <em>H</em> against it. Comparable in magnitude, not the same quantity.',
  'index.organs.summary': 'Organ dose estimates (ICRP-60)',
  'index.organs.pending': 'Computing organ depth-doses…',
  'index.organs.foot':
    'Approximate 1-D estimates: dose at 0.007 / 0.3 / 5 g/cm² water depth behind the shield stack (NASA shallow / eye / BFO depth-dose convention); Q(L) per ICRP-60. Bars compare the worst 30 days of absorbed dose with NASA-STD-3001 30-day limits (mGy-Eq; RBE not modeled). Chronic GCR sits far below these deterministic limits — they exist mainly for solar-particle events, which DOSEFIELD does not model. Refer to HZETRN/OLTARIS for organ-level mission planning.',
  'index.organ.bfo': 'Blood-forming organs',
  'index.organ.eye': 'Eye lens',
  'index.organ.skin': 'Skin',
  'index.sens.summary': 'Sensitivity — what moves this number',
  'index.sens.foot':
    "Each row: the mission total recomputed after the stated change, relative to the current configuration — read from the same curves the chart plots (no extra model runs, no approximations beyond the chart's own 1 g/cm² grid). Duration is exactly linear by model construction (constant GCR rate, no solar-cycle variation). Solar modulation W has no row because its effect requires a full recompute — drag the W slider to see it live.",
  'index.sens.noteCurve': 'same curve the chart plots',
  'index.sens.noteRanking': 'validated H-content ranking',
  'index.sens.twoLayer': 'Layer sensitivities: switch to single-layer view',
  'index.sens.twoLayerNote': 'two-layer doses come from the worker, not the plotted curves — no stale numbers shown',
  'index.sens.duration': 'Mission duration +20%',
  'index.sens.durationNote': 'exactly linear by construction',
  'index.export.png': 'PNG · print',
  'index.export.sensTitle': 'Download the sensitivity comparison as a print-resolution PNG',
  'index.export.chartTitle': 'Download this chart as a print-resolution PNG (3200 px wide, caption baked in)',
  'index.export.report': 'Export report',
  'index.export.reportTitle': 'Download this configuration and its computed doses as a plain-text report',
  'index.export.saved': 'Saved ✓',
  'index.chart.h2': 'Dose-Equivalent vs Shield Areal Density',
  'index.chart.aria':
    'Line chart: dose-equivalent in millisievert per day versus shield areal density from 0 to 40 grams per square centimetre, one curve per material (aluminium, polyethylene, water, hydrogen, methane), with the current configuration marked.',
  'index.legend.current': 'current',
  'index.legend.band': '± input uncertainty (active material)',
  'index.chart.stand.html': 'On the printed stand: <a href="./evidence.html#fig-09">Рис. 9</a>',
  'index.timeline.h2': 'Cumulative Dose Over Mission',
  'index.timeline.stand': 'On the printed stand: no separate figure (site only)',
  'index.timeline.aria':
    'Line chart: cumulative dose-equivalent in sievert over the mission days at the current dose rate, with the NASA 600 millisievert career limit and the NCRP 50 millisievert occupational reference marked.',
  'index.spectrum.h2': 'Dose Rate Contribution by Ion Energy',
  'index.spectrum.note':
    'Incident GCR spectrum (before shielding) · dose-equivalent contribution per decade of ion energy, dH/dlog₁₀T · updates with solar modulation W · its integral over the axis equals the free-space dose rate (verified to <0.01%)',
  'index.spectrum.aria':
    'Log-log line chart: dose-equivalent contribution per decade of ion kinetic energy from 10 to 100,000 MeV per nucleon for the incident GCR field, with the peak-contribution energy marked.',
  'index.spectrum.total': 'total (all Z = 1–28)',
  'index.spectrum.showIons': 'Show H·He·C·O·Fe',
  'index.spectrum.stand.html': 'On the printed stand: <a href="./evidence.html#fig-02">Рис. 2</a>',
  'index.shielded.h2': 'Same Contribution, Behind the Shield',
  'index.shielded.stand': 'On the printed stand: no separate figure (site only)',
  'index.shielded.note.html':
    'Residual field at the scoring point · dose-equivalent contribution per decade of <strong>residual</strong> energy, dH/dlog₁₀E_out · updates with shield material, areal density, solar modulation and nuclear mode.',
  'index.shielded.warning.html':
    '<strong>Different abscissa from the panel above.</strong> That one is differential in the <em>incident</em> energy the ion arrives with; this one in the <em>residual</em> energy it still carries after crossing the shield — the variable the shielded dose integral is taken over. The two are separate physical quantities and are deliberately not drawn on a shared axis or re-projected into each other’s coordinates. Compare the shapes, not the abscissae point by point.',
  'index.shielded.aria':
    'Log-log line chart: dose-equivalent contribution per decade of residual ion kinetic energy from 1 to 100,000 MeV per nucleon at the scoring point behind the shield, with the peak-contribution energy marked.',
  'index.computing': 'computing…',
  'index.validation.h2': 'Validation Suite',
  'index.validation.run': 'Run validation',
  'index.validation.running': 'Running…',
  'index.validation.runningHint': 'Running live physics checks…',
  'index.validation.hint': 'Runs the live physics checks behind this model.',
  'index.context.rad':
    'These are the real 2011–2012 cruise conditions. The main readout by default is the worst case (solar minimum, W = 0; Al\u00a010\u00a0g/\u2060cm²), so its dose is higher.',
  'index.validation.stand.html': 'On the printed stand: <a href="./evidence.html#fig-03">Рис. 3</a> (stopping power vs NIST PSTAR) and <a href="./evidence.html#fig-04">Рис. 4</a> (model vs MSL/RAD)',
  'index.self.summary': 'Automated self-checks',
  'index.self.running': 'running…',
  'index.self.hint': 'Model invariants re-verified on every configuration change.',
  'index.self.foot':
    'Physics invariants checked live in the worker: thick-shield dose reduction, solar-modulation monotonicity, zero thickness reproducing free space, material ordering, and stopping power within the PSTAR tolerance. The same checks run in CI. The dot in the page corner is green only while all five hold.',
  'index.self.lampPending': 'Automated self-checks: running…',
  'index.self.lamp': 'Automated self-checks: {pass}/{total} pass — see Validation Suite',
  'index.self.count': '{pass}/{total} pass',
  'index.self.ok': 'OK',
  'index.self.fail': 'FAIL',
  'index.self.thick': 'Thick shielding reduces dose',
  'index.self.mono': 'Solar modulation monotonic (↑W → ↓dose)',
  'index.self.zero': 'Zero thickness = free space',
  'index.self.order': 'Material ordering H₂ < PE < Al',
  'index.self.pstar': 'Stopping power within PSTAR tolerance',
  'index.val.pstar': 'Proton stopping power vs NIST PSTAR',
  'index.val.ranking': 'Shields rank by hydrogen content: H₂ < CH₄ < PE < water < Al',
  'index.status.computing': 'COMPUTING',
  'index.status.ready': 'READY',

  // ---- charts (canvas text, PNG export captions) --------------------------------------------
  'chart.dose.x': 'shield areal density  (g/cm²)',
  'chart.dose.y': 'dose-equivalent  (mSv/day)',
  'chart.tip.unit': 'mSv/day, dose equivalent',
  'chart.timeline.x': 'mission day',
  'chart.timeline.y': 'cumulative dose-equivalent  (Sv)',
  'chart.timeline.annual': 'Annual Limit (50 mSv) · NCRP occupational',
  'chart.timeline.career': 'NASA Career Limit (600 mSv)',
  'chart.timeline.reached': 'Limit reached on day {day}',
  'chart.timeline.reachedShort': 'day {day}',
  'chart.timeline.exceeds': 'EXCEEDS NASA CAREER LIMIT',
  'chart.spec.xIncident': 'incident kinetic energy  (MeV/n, log)',
  'chart.spec.xResidual': 'residual kinetic energy behind shield  (MeV/n, log)',
  'chart.spec.y': 'dose contribution  (mSv/day per decade, log)',
  'chart.spec.peak': 'peak contribution: {energy} MeV/n',
  'chart.caption.footer': 'DOSEFIELD — izbanovj3-prog.github.io/DOSEFIELD · generated {date}',
  'chart.caption.config': '{title} — {preset} preset · {mats} · W = {W} (Matthiä 2013) · {mode} · {days} d',
  'chart.caption.modeFrag': 'primaries + simplified fragmentation',
  'chart.caption.modePrim': 'primaries only',
  'chart.caption.dose': 'Dose-equivalent vs shield areal density',
  'chart.caption.timeline': 'Cumulative dose over mission',
  'chart.caption.spectrum': 'Dose-rate contribution per decade of INCIDENT ion energy (GCR before shielding) — W = {W} (Matthiä 2013)',
  'chart.caption.shielded': 'Dose-rate contribution per decade of RESIDUAL ion energy behind the shield',
  'chart.caption.sens': 'Sensitivity — mission-total response',

  // ---- methods.html ---------------------------------------------------------------------------
  'methods.title': 'DOSEFIELD · Methods & Limitations',
  'methods.meta.description':
    'Full methods for DOSEFIELD: every equation, every cited constant, a hand-checkable worked example, and the structured limitations table.',
  'methods.subtitle': "Methods & limitations — rendered from the repo's METHODS.md and README, not retyped",
  'methods.loading': 'Rendering METHODS.md…',
  'methods.limitationsNote.html':
    'This table is imported verbatim from the repository README (section “Limitations, structured”) — the same file a reviewer sees on GitHub.',

  // ---- evidence.html --------------------------------------------------------------------------
  'evidence.title': 'DOSEFIELD · Evidence',
  'evidence.meta.description':
    'DOSEFIELD evidence: pre-registered hypotheses with their verdicts, and the ten stand figures with the committed result files behind every number.',
  'evidence.skip': 'Skip to the evidence',
  'evidence.subtitle': 'Evidence — pre-registered hypotheses, verdicts and the stand figures',
  'evidence.h1': 'Evidence',
  'evidence.intro.html':
    'What was predicted before any number was computed, what came out, and the figures of the printed stand. Each prediction (П1–П3, and those of analyses 01, 04–07) was committed to <code>prereg/</code> before its analysis ran. H0 is different: it is an <em>a posteriori</em> observation, noticed in the already published comparison with MSL/RAD, and was not pre-registered. The verdicts below are read from the committed result files at build time and shown as they came out, including the falsified ones.',
  'evidence.langNote.html':
    'Hypothesis texts and figure captions are in Russian, exactly as on the stand and in <code>evidence/daryn/</code>, so nothing is re-translated or re-typed (numbers use a decimal comma). The source of every figure is given as a path in the repository; <code>figures/stand/INDEX.md</code> lists the JSON keys behind each number.',
  'evidence.hyp.h2': 'Hypotheses and verdicts',
  'evidence.hyp.loading': 'Loading hypotheses…',
  'evidence.fig.h2': 'Stand figures',
  'evidence.fig.intro.html':
    'Ten figures, 45 cm wide (PNG at 300 dpi in <code>figures/stand/</code>); here as SVG. The printed stand carries Рис. 1, 3, 4, 8, 9 and 10 redrawn at the width of its columns (<code>figures/stand_print/</code>, labels ≥ 24 pt); Рис. 2, 5, 6 and 7 go on the A3 handout. Select a figure to open it full size.',
  'evidence.col.hypothesis': 'Hypothesis',
  'evidence.col.prediction': 'Prediction',
  'evidence.col.result': 'Result',
  'evidence.col.verdict': 'Verdict',
  'evidence.col.prereg': 'Pre-registered',
  'evidence.table.caption': 'Hypotheses, predictions, results and verdicts',
  'evidence.posthoc': 'post hoc',
  'evidence.notPrereg': 'no — noticed after the numbers',
  'evidence.commitTitle': 'Pre-registration commit {commit} on GitHub',
  'evidence.note.waiting': '«нет данных» ({ids}): the result file does not exist yet. ',
  'evidence.note.fig10': 'The predictions of the individual analyses (01, 04–07) and their verdicts are in figure 10 below.',
};
