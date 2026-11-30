// Entry point: fills source-backed blocks, wires scroll scenes, workbench, EEG replay, genetics lights, and mobile nav.
// Nothing here talks to the network except two same-origin files fetched on demand (brain mesh and replayed EEG).
import { $ } from './lib/dom.js';
import { renderStatic } from './render.js';
import { initWorkbench } from './workbench.js';
import { initGenes } from './genes-ui.js';
import { initEegReplay } from './eeg-replay.js';
import { createGeneScene } from './gene-scene.js';

const root = document.documentElement;
const motionMq = matchMedia('(prefers-reduced-motion: reduce)');
const forceFull = new URLSearchParams(location.search).get('motion') === 'full';
let reduced = !forceFull && motionMq.matches;
root.dataset.motion = reduced ? 'reduced' : 'full';
const clamp01 = (x) => Math.min(1, Math.max(0, x));

renderStatic();
initGenes();
initWorkbench();
initEegReplay();

// ---- header section scroll-spy (also observes #hero and #gene to clear stale active states) ----
const bar = $('bar');
const updateBarScroll = () => bar.classList.toggle('is-scrolled', window.scrollY > 24);
updateBarScroll();

const links = [...document.querySelectorAll('#nav a')];
const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
const spy = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const match = byId.get(e.target.id) ?? null;
    links.forEach((a) => a.setAttribute('aria-current', String(a === match)));
  }
}, { rootMargin: '-45% 0px -50% 0px' });
for (const id of ['hero', 'gene', ...byId.keys()]) {
  const s = document.getElementById(id);
  if (s) spy.observe(s);
}

// ---- scroll-reveal choreography ----
document.querySelectorAll('.sec-head').forEach((el) => { el.dataset.reveal = ''; });
let revealObserver = null;
function initRevealObserver() {
  if (reduced || !('IntersectionObserver' in window)) {
    document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'));
    return;
  }
  root.dataset.reveal = 'ready';
  if (revealObserver) return;
  revealObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-in');
      revealObserver.unobserve(entry.target);
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('[data-reveal]:not(.is-in)').forEach((el) => revealObserver.observe(el));
}
initRevealObserver();

// ---- mobile navigation drawer ----
const navToggle = $('navToggle');
const mobileNav = $('mobileNav');
function setMobileNav(open) {
  mobileNav.hidden = !open;
  navToggle.setAttribute('aria-expanded', String(open));
}
navToggle.addEventListener('click', () => setMobileNav(mobileNav.hidden));
mobileNav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMobileNav(false)));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !mobileNav.hidden) {
    setMobileNav(false);
    navToggle.focus();
  }
});
document.addEventListener('click', (e) => {
  if (!mobileNav.hidden && !mobileNav.contains(e.target) && !navToggle.contains(e.target)) setMobileNav(false);
});

// ---- scroll scenes: progress inside each tall track ----
const progressIn = (track) => {
  const r = track.getBoundingClientRect();
  return clamp01(-r.top / Math.max(1, r.height - window.innerHeight));
};
const heroTrack = $('heroTrack');
const geneTrack = $('geneTrack');
const heroPlay = $('heroPlay');
const genePlay = $('genePlay');
const heroProgress = $('heroProgress');
const geneProgress = $('geneProgress');
let hero = null;

function syncHeroPlay(playing) {
  const active = Boolean(playing);
  heroPlay.textContent = active ? 'Pause' : 'Play';
  heroPlay.setAttribute('aria-pressed', String(active));
}
function syncGenePlay(playing) {
  const active = Boolean(playing);
  genePlay.textContent = active ? 'Pause' : 'Play';
  genePlay.setAttribute('aria-pressed', String(active));
}
const gene = createGeneScene({ canvas: $('geneCv'), caption: $('geneCaption'), badge: $('geneBadge'), note: $('geneNote'), bar: $('geneBar'), reduced, onAutoPlayChange: syncGenePlay });
genePlay.addEventListener('click', () => gene.toggleAutoPlay());
heroPlay.disabled = false;
heroPlay.addEventListener('click', () => {
  hero?.toggleAutoPlay?.();
});

let ticking = false;
let lastScrollY = window.scrollY;
function bindProgressClick(el, track, getScene) {
  el.addEventListener('click', (e) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = clamp01((e.clientX - rect.left) / rect.width);
    const scene = getScene();
    if (reduced) {
      scene?.setProgress?.(frac, { immediate: true });
      return;
    }
    const trackRect = track.getBoundingClientRect();
    const trackTop = window.scrollY + trackRect.top;
    const span = Math.max(1, trackRect.height - window.innerHeight);
    window.scrollTo({ top: trackTop + frac * span, behavior: 'auto' });
    lastScrollY = window.scrollY;
    scene?.setProgress?.(frac);
  });
}
bindProgressClick(heroProgress, heroTrack, () => hero);
bindProgressClick(geneProgress, geneTrack, () => gene);

function update() {
  ticking = false;
  updateBarScroll();
  if (reduced) return;
  const sy = window.scrollY;
  const scrolled = Math.abs(sy - lastScrollY) >= 2;
  if (scrolled) lastScrollY = sy;
  if (scrolled || !hero?.autoPlaying) hero?.setProgress(progressIn(heroTrack));
  if (scrolled || !gene.autoPlaying) gene.setProgress(progressIn(geneTrack));
}
window.addEventListener('scroll', () => {
  updateBarScroll();
  if (!ticking) { ticking = true; requestAnimationFrame(update); }
}, { passive: true });
window.addEventListener('resize', update);

function applyMotionPref() {
  reduced = !forceFull && motionMq.matches;
  root.dataset.motion = reduced ? 'reduced' : 'full';
  heroPlay.disabled = false;
  hero?.setReduced?.(reduced);
  gene.setReduced(reduced);
  if (reduced) {
    hero?.setAutoPlay?.(false);
    gene.setAutoPlay(false);
    hero?.setProgress?.(0.97, { immediate: true });
    $('heroBar').style.transform = 'scaleX(0.97)';
    gene.setProgress(0.95, { immediate: true });
    document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'));
  } else {
    initRevealObserver();
    lastScrollY = window.scrollY;
    hero?.setProgress?.(progressIn(heroTrack), { immediate: true });
    gene.setProgress(progressIn(geneTrack), { immediate: true });
    update();
  }
}
motionMq.addEventListener('change', applyMotionPref);
if (reduced) {
  gene.setProgress(0.95, { immediate: true });
  $('heroBar').style.transform = 'scaleX(0.97)';
} else {
  gene.setProgress(progressIn(geneTrack), { immediate: true });
}

// ---- 3D hero starts after first paint; the rest of the page works if WebGL is unavailable ----
async function startHero() {
  try {
    const { createHero } = await import('./hero.js');
    hero = createHero({
      canvas: $('heroGl'), viewport: $('heroStage'), eegCanvas: $('heroEeg'), chip: $('heroChip'), caption: $('heroCaption'), loading: $('heroLoading'), bar: $('heroBar'),
      modelUrl: './assets/models/brain.glb', lightModelUrl: './assets/models/brain_light.glb',
      reduced,
      initialProgress: reduced ? 0.97 : progressIn(heroTrack),
      onAutoPlayChange: syncHeroPlay,
    });
    await hero.ready;
    hero?.setReduced?.(reduced);
    hero?.setProgress?.(reduced ? 0.97 : progressIn(heroTrack), { immediate: true });
    update();
  } catch (err) {
    console.error(err);
    $('heroLoading').textContent = 'The 3D scene could not start (' + (err && err.message ? err.message : err) + '). The rest of the page works.';
    $('heroLoading').hidden = false;
  }
}
(window.requestIdleCallback ?? ((f) => setTimeout(f, 60)))(startHero);
update();
