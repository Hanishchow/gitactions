// Entry point: fills the source-backed blocks, wires the two scroll scenes (the brain and the gene), the workbench, the
// EEG replay and the genetics lights. Nothing here talks to the network except two same-origin files that are fetched
// on demand (the brain mesh and the replayed EEG).
import { $ } from './lib/dom.js';
import { renderStatic } from './render.js';
import { initWorkbench } from './workbench.js';
import { initGenes } from './genes-ui.js';
import { initEegReplay } from './eeg-replay.js';
import { createGeneScene } from './gene-scene.js';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduced) root.dataset.motion = 'reduced';
const clamp01 = (x) => Math.min(1, Math.max(0, x));

renderStatic();
initWorkbench();
initGenes();
initEegReplay();

// ---- the header turns solid after the first scroll; the nav marks the section in view ----
const bar = $('bar');
const onBar = () => bar.classList.toggle('solid', window.scrollY > 40);
onBar();
const links = [...document.querySelectorAll('#nav a')];
const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
const spy = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting && byId.has(e.target.id)) links.forEach((a) => a.setAttribute('aria-current', String(a === byId.get(e.target.id))));
}, { rootMargin: '-45% 0px -50% 0px' });
byId.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });

// ---- reveal on scroll ----
if ('IntersectionObserver' in window && !reduced) {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.08 });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
} else document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));

// ---- the scroll scenes: progress is where the page is inside a tall track ----
const progressIn = (track) => { const r = track.getBoundingClientRect(); return clamp01(-r.top / Math.max(1, r.height - window.innerHeight)); };
const heroTrack = $('heroTrack'), geneTrack = $('geneTrack');
let hero = null;
const gene = createGeneScene({ canvas: $('geneCv'), caption: $('geneCaption'), badge: $('geneBadge'), note: $('geneNote') });

let ticking = false;
function update() {
  ticking = false;
  onBar();
  if (reduced) return;
  hero?.setProgress(progressIn(heroTrack));
  gene.setProgress(progressIn(geneTrack));
}
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
window.addEventListener('resize', () => { gene.resize(); update(); });

if (reduced) { gene.setProgress(0.95); $('heroBar').style.width = '97%'; }

// ---- the 3D hero starts after the first paint; the page works if it cannot ----
async function startHero() {
  try {
    const { createHero } = await import('./hero.js');
    hero = createHero({
      canvas: $('heroGl'), viewport: $('heroStage'), eegCanvas: $('heroEeg'), chip: $('heroChip'), caption: $('heroCaption'), loading: $('heroLoading'), bar: $('heroBar'),
      modelUrl: './assets/models/brain.glb', lightModelUrl: './assets/models/brain_light.glb', still: reduced ? 0.97 : undefined,
    });
    await hero.ready;
    update();
  } catch (err) {
    console.error(err);
    $('heroLoading').textContent = 'The 3D scene could not start (' + (err && err.message ? err.message : err) + '). The rest of the page works.';
    $('heroLoading').hidden = false;
  }
}
(window.requestIdleCallback ?? ((f) => setTimeout(f, 60)))(startHero);
update();
