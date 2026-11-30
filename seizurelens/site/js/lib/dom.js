import { doiUrl } from './format.js';

// Tiny DOM helpers. The dollar function is document.getElementById and is the only way the scripts look elements up by id
// (a test checks that every id used here exists in index.html).
export const $ = (id) => document.getElementById(id);

/** h('div', { class: 'x', onClick: fn, 'aria-label': 'y' }, child, 'text', ...) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
export const mount = (el, ...kids) => { clear(el).append(...kids.flat(Infinity).filter(Boolean)); return el; };

/** A link to a DOI that opens doi.org, validated via doiUrl(). */
export function doiLink(doi, text) {
  const d = String(doi ?? '').trim().replace(/^doi:/i, '');
  const url = doiUrl(d);
  if (!url) return h('span', {}, text ?? String(doi ?? ''));
  return h('a', { href: url, rel: 'noopener', target: '_blank' }, text ?? `doi:${d}`);
}
