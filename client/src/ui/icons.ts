const SVG = 'http://www.w3.org/2000/svg';

const MICROPHONE = [
  'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z',
  'M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6',
];
const SPEAKER = [
  'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z',
  'M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
];
const EAR = [
  'M7 10a5 5 0 0 1 10 0c0 4-4 4.5-4 8a2.5 2.5 0 0 1-4.6 1.4',
  'M10 10.5a2 2 0 0 1 4 0c0 1.6-1.6 1.8-1.8 3.2',
];
const PATHS = { microphone: MICROPHONE, speaker: SPEAKER, ear: EAR } as const;
const CROSSED_OUT = 'M4 4l16 16';

/** Line drawings on a grid of 24. Decoration only: the element around them needs a name in words. */
export function voiceIcon(kind: keyof typeof PATHS, on: boolean): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const paths = PATHS[kind];
  for (const d of on ? paths : [...paths, CROSSED_OUT]) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}
