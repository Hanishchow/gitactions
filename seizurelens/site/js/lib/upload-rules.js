// What the upload placeholder accepts. Pure, so it can be tested and reused by the real analyser later.
// The clip never leaves the browser: it is previewed through an object URL and nothing is sent anywhere.

export const ACCEPTED_EXT = ['.mp4', '.mov', '.m4v', '.webm', '.ogv'];
export const ACCEPT_ATTR = 'video/mp4,video/quicktime,video/webm,video/ogg,.mp4,.mov,.m4v,.webm,.ogv';
export const MAX_BYTES = 600 * 1024 * 1024; // 600 MB: a few minutes of phone video
export const MIN_BYTES = 10 * 1024;

/** @param {{name?:string,type?:string,size?:number}|null|undefined} file */
export function validateVideoFile(file) {
  if (!file || typeof file !== 'object') return { ok: false, reason: 'No file was chosen.' };
  const name = String(file.name ?? '');
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
  const type = String(file.type ?? '');
  const looksVideo = type.startsWith('video/') || ACCEPTED_EXT.includes(ext);
  if (!looksVideo) return { ok: false, reason: `That does not look like a video (${ext || type || 'unknown type'}). Use MP4, MOV, M4V, WebM or OGV.` };
  const size = Number(file.size);
  if (!Number.isFinite(size) || size < MIN_BYTES) return { ok: false, reason: 'That file is empty or too small to be a video.' };
  if (size > MAX_BYTES) return { ok: false, reason: `That file is larger than ${Math.round(MAX_BYTES / 1024 / 1024)} MB. Trim it to the event itself (a few minutes at most).` };
  return { ok: true, reason: '' };
}

/** The four analysis steps the workbench shows, in order, with their state for a given situation. */
export const PIPELINE_STEPS = [
  { id: 'clip', label: 'Clip on this device', detail: 'Previewed locally. Nothing is uploaded.' },
  { id: 'landmarks', label: 'Face and pose landmarks', detail: 'MediaPipe in the browser, lazy-loaded.' },
  { id: 'signs', label: 'Signs measured', detail: 'Eyes, head movement, limb asynchrony, bursts.' },
  { id: 'ledger', label: 'Evidence ledger', detail: 'Probability with its range.' },
];

/**
 * @param {{hasClip:boolean, analyserReady:boolean, running:boolean, measured:boolean}} s
 * @returns {Array<{id:string,label:string,detail:string,state:'done'|'active'|'waiting'|'pending'}>}
 */
export function pipelineState(s) {
  return PIPELINE_STEPS.map((step) => {
    let state = 'pending';
    if (step.id === 'clip') state = s.hasClip ? 'done' : 'waiting';
    else if (step.id === 'landmarks') state = s.measured ? 'done' : s.running ? 'active' : s.hasClip && s.analyserReady ? 'waiting' : 'pending';
    else if (step.id === 'signs') state = s.measured ? 'done' : s.running ? 'active' : 'pending';
    else if (step.id === 'ledger') state = s.measured || s.manualEntries ? 'done' : 'pending';
    return { ...step, state };
  });
}
