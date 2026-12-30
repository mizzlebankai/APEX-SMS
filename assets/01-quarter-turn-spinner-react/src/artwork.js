import { TAU, wave, arc, mix } from './indicator-drawing.js';

export function paint(ctx, phase, o) {
  for (let i = 0; i < 4; i++) {
    const step = (i * TAU) / 4,
      lift = wave(phase - i / 4) ** 3;
    const start = step + phase * TAU + 0.09;
    arc(
      ctx,
      0,
      0,
      64 - o.offset * (1 - lift),
      start,
      start + TAU / 4 - 0.21,
      mix(o.accent, o.ink, 0.1 + 0.9 * lift),
      o.weight,
    );
  }
}
