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
let reduced = motionMq.matches;
if (reduced) root.dataset.motion = 'reduced';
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
const heroProgress = $('heroProgress');
let hero = null;
const gene = createGeneScene({ canvas: $('geneCv'), caption: $('geneCaption'), badge: $('geneBadge'), note: $('geneNote') });

function syncHeroPlay(playing) {
  const active = Boolean(playing);
  heroPlay.textContent = active ? 'Pause' : 'Play';
  heroPlay.setAttribute('aria-pressed', String(active));
}
heroPlay.disabled = false;
heroPlay.addEventListener('click', () => {
  hero?.toggleAutoPlay?.();
});
heroProgress.addEventListener('click', (e) => {
  const rect = heroProgress.getBoundingClientRect();
  if (rect.width <= 0) return;
  const frac = clamp01((e.clientX - rect.left) / rect.width);
  hero?.setProgress?.(frac);
  if (!reduced) {
    const trackRect = heroTrack.getBoundingClientRect();
    const trackTop = window.scrollY + trackRect.top;
    const span = Math.max(1, trackRect.height - window.innerHeight);
    window.scrollTo({ top: trackTop + frac * span, behavior: 'auto' });
    lastScrollY = window.scrollY;
  }
});

let ticking = false;
let lastScrollY = window.scrollY;
function update() {
  ticking = false;
  updateBarScroll();
  if (reduced) return;
  const sy = window.scrollY;
  if (Math.abs(sy - lastScrollY) > 4) {
    lastScrollY = sy;
    hero?.setProgress(progressIn(heroTrack));
  }
  gene.setProgress(progressIn(geneTrack));
}
window.addEventListener('scroll', () => {
  updateBarScroll();
  if (!ticking) { ticking = true; requestAnimationFrame(update); }
}, { passive: true });
window.addEventListener('resize', update);

function applyMotionPref() {
  reduced = motionMq.matches;
  root.dataset.motion = reduced ? 'reduced' : 'full';
  heroPlay.disabled = false;
  hero?.setReduced?.(reduced);
  if (reduced) {
    syncHeroPlay(false);
    gene.setProgress(0.95);
    $('heroBar').style.transform = 'scaleX(0.97)';
    document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'));
  } else {
    initRevealObserver();
    lastScrollY = window.scrollY;
    if (progressIn(heroTrack) < 0.05) {
      hero?.setAutoPlay?.(true);
    } else {
      hero?.setProgress?.(progressIn(heroTrack));
    }
    update();
  }
}
motionMq.addEventListener('change', applyMotionPref);
if (reduced) { gene.setProgress(0.95); $('heroBar').style.transform = 'scaleX(0.97)'; }

// ---- 3D hero starts after first paint; the rest of the page works if WebGL is unavailable ----
async function startHero() {
  try {
    const { createHero } = await import('./hero.js');
    hero = createHero({
      canvas: $('heroGl'), viewport: $('heroStage'), eegCanvas: $('heroEeg'), chip: $('heroChip'), caption: $('heroCaption'), loading: $('heroLoading'), bar: $('heroBar'),
      modelUrl: './assets/models/brain.glb', lightModelUrl: './assets/models/brain_light.glb', initialProgress: reduced ? 0.97 : 0,
      onAutoPlayChange: syncHeroPlay,
    });
    await hero.ready;
    hero?.setReduced?.(reduced);
    if (!reduced && progressIn(heroTrack) < 0.05) {
      hero?.setAutoPlay?.(true);
    } else if (!reduced) {
      hero?.setProgress?.(progressIn(heroTrack));
    }
    update();
  } catch (err) {
    console.error(err);
    $('heroLoading').textContent = 'The 3D scene could not start (' + (err && err.message ? err.message : err) + '). The rest of the page works.';
    $('heroLoading').hidden = false;
  }
}
(window.requestIdleCallback ?? ((f) => setTimeout(f, 60)))(startHero);
update();
