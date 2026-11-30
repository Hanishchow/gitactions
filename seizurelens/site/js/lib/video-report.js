// Research-only text export for an actual analyser response; never used by the scripted example.
import { VIDEO_IDS } from './workbench-model.js';

export function videoReportText(analysis) {
  if (!analysis || typeof analysis.observations !== 'object' || !analysis.observations || Array.isArray(analysis.observations)) {
    throw new Error('The analyser returned no observations.');
  }
  const lines = [
    'SEIZURELENS — EXPERIMENTAL VIDEO OBSERVATIONS',
    'Research prototype; not a diagnosis or a basis for treatment.',
    'Results require human review and have not been clinically validated.',
    '',
  ];
  for (const id of VIDEO_IDS) {
    const value = analysis.observations[id];
    lines.push(`${id.replaceAll('_', ' ')}: ${value === true ? 'yes' : value === false ? 'no' : 'unknown'}`);
  }
  if (Array.isArray(analysis.notes) && analysis.notes.length) {
    lines.push('', 'Analyser notes:');
    for (const note of analysis.notes.slice(0, 50)) lines.push('- ' + String(note).replace(/[\r\n]+/g, ' ').slice(0, 500));
  }
  return lines.join('\n') + '\n';
}

export function downloadVideoReport(text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'seizurelens-video-observations.txt';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
