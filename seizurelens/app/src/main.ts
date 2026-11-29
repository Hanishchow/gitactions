import './styles.css';
import { $, clear, h } from './dom.ts';
import { pct } from './ledgerState.ts';
import { STEPS, newApp, renderEventClock, renderLedger, viewCapture, viewCase, viewEeg, viewEvidence, viewGenetics, viewReport } from './views.ts';
import { emergencyBanner } from './clock.ts';
import { DISCLAIMER } from './texts.ts';

const main = $('#main');
const stepper = $('#stepper');
const chip = $('#probChip');
const emergency = $('#emergency');

const app = newApp(() => {
  updateChip();
  const ledger = document.getElementById('ledger');
  if (ledger) renderLedger(app, ledger);
});

const views = [viewCase, viewCapture, viewEvidence, viewEeg, viewGenetics, viewReport];

function updateChip(): void {
  const r = app.view.result;
  chip.textContent = `${app.case.source === 'demo' ? 'Example · ' : ''}Estimate ${pct(r.probEpileptic)} (range ${pct(r.interval[0])} to ${pct(r.interval[1])})${r.conflict ? ' · signs disagree' : ''}`;
  chip.classList.toggle('conflict', r.conflict);
}

function drawStepper(): void {
  clear(stepper);
  const list = h('ol', {});
  STEPS.forEach((name, i) => {
    const b = h('button', { type: 'button', class: i === app.step ? 'current' : '', 'aria-current': i === app.step ? 'step' : null, onClick: () => go(i) }, h('span', { class: 'num' }, i + 1), ' ', name);
    list.append(h('li', {}, b));
  });
  stepper.append(list);
}

function go(i: number): void {
  main.firstElementChild?.dispatchEvent(new Event('seizurelens:dispose'));
  app.step = Math.max(0, Math.min(STEPS.length - 1, i));
  history.replaceState(null, '', `#${STEPS[app.step]!.toLowerCase()}`);
  drawStepper();
  clear(main);
  main.append(views[app.step]!(app));
  const nav = h('div', { class: 'row pager noprint' },
    h('button', { type: 'button', class: 'ghost', disabled: app.step === 0, onClick: () => go(app.step - 1) }, 'Back'),
    h('button', { type: 'button', disabled: app.step === STEPS.length - 1, onClick: () => go(app.step + 1) }, app.step === STEPS.length - 2 ? 'Report' : 'Next'),
  );
  main.append(nav);
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

document.addEventListener('seizurelens:navigate', (event: Event) => {
  const target = (event as CustomEvent<unknown>).detail;
  if (typeof target === 'number' && Number.isInteger(target)) go(target);
});

// the 5-minute banner and the clocks tick once a second
function tick(): void {
  const c = app.clock;
  const elapsed = c.running ? (performance.now() - c.startMs) / 1000 + c.extraS : 0;
  const banner = emergencyBanner(elapsed, c.running);
  emergency.hidden = !banner.show;
  emergency.textContent = banner.message;
  const box = document.querySelector<HTMLElement>('.clockbox');
  if (box) renderEventClock(app, box);
}

$('#disclaimer').textContent = DISCLAIMER;
updateChip();
const wanted = STEPS.findIndex((s) => `#${s.toLowerCase()}` === location.hash);
go(wanted >= 0 ? wanted : 0);
setInterval(tick, 1000);
