import { indicatorPaintOptions } from './indicator-contract.js';

// The painter works in design coordinates. Only indeterminate artwork needs a clock.
export function mountIndicator(host, initial, contract, paint, viewBox, resolveAppearance) {
  if (!host?.ownerDocument?.defaultView) throw new TypeError('Mount the indicator in a DOM element.');
  const doc = host.ownerDocument;
  const view = doc.defaultView;
  const root = doc.createElement('div');
  const canvas = doc.createElement('canvas');
  const readout = doc.createElement('span');
  const fallback = doc.createElement('span');
  const fallbackCaption = doc.createElement('span');
  const fallbackMeter = doc.createElement('progress');
  fallbackMeter.max = 100;
  fallbackMeter.style.maxWidth = '85%';
  fallback.append(fallbackCaption, fallbackMeter);
  const context = canvas.getContext('2d');
  const motion = view.matchMedia('(prefers-reduced-motion: reduce)');
  const contrast = view.matchMedia('(forced-colors: active)');
  let options = contract.normalize(initial);
  let paintOptions = indicatorPaintOptions(options);
  const animated = 'period' in options;
  let phase = 0;
  let previousTime = null;
  let frame = 0;
  let paused = false;
  let disposed = false;
  let visible = !view.IntersectionObserver;

  root.className = 'tw-' + contract.templateId;
  root.setAttribute('role', 'progressbar');
  root.setAttribute('aria-valuemin', '0');
  root.setAttribute('aria-valuemax', '100');
  for (const child of [canvas, readout, fallback]) child.setAttribute('aria-hidden', 'true');
  readout.className = 'indicator-readout';
  fallback.className = 'indicator-fallback';
  root.append(canvas, readout, fallback);
  host.append(root);

  function presentation() {
    root.style.setProperty('--indicator-width', (options.size ?? options.width) + 'px');
    root.style.setProperty('--indicator-height', (options.size ?? options.height) + 'px');
    root.style.setProperty(
      '--indicator-ratio',
      (options.size ?? options.width) / (options.size ?? options.height),
    );
    const appearance = resolveAppearance?.(root, options) ?? options;
    root.style.setProperty('--indicator-ink', appearance.ink);
    root.style.setProperty('--indicator-accent', appearance.accent || appearance.ink);
    paintOptions = indicatorPaintOptions(appearance);
    const lang = host.closest('[lang]')?.lang;
    const portuguese = /^pt(-|$)/i.test(lang);
    const status = !paintOptions.showPercent && options.readout !== 'off'
      ? contract.readoutText?.(options, lang) || options.label || 'Loading'
      : '';
    const name = host.getAttribute('aria-label') || (contract.readoutText ? status : options.label) || (portuguese ? 'Carregando' : 'Loading');
    const amount = Math.round(paintOptions.displayPercent) + '%';
    const spoken = options.readout === 'down'
      ? amount + (portuguese ? ' restantes' : ' remaining')
      : Math.round(options.progress) + (portuguese ? '% concluído' : '% complete');
    // All text statuses use the same layout as the original loading caption.
    root.dataset.readout = status ? 'loading' : options.readout;
    root.setAttribute('aria-label', name);
    if (contract.measured || paintOptions.showPercent) {
      root.setAttribute('aria-valuenow', String(options.progress));
      root.setAttribute('aria-valuetext', spoken);
    } else {
      root.removeAttribute('aria-valuenow');
      root.removeAttribute('aria-valuetext');
    }
    readout.textContent = paintOptions.showPercent ? amount : status;
    readout.hidden = !readout.textContent;
    fallbackCaption.textContent = readout.textContent;
    fallbackCaption.hidden = readout.hidden;
    fallbackMeter.hidden = !readout.hidden;
    if (contract.measured) fallbackMeter.value = options.progress;
    else fallbackMeter.removeAttribute('value');
    root.toggleAttribute('data-text-fallback', !context || contrast.matches);
  }

  function draw() {
    if (!context || disposed || contrast.matches) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(3, view.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, w, h);
    context.setTransform(w / viewBox[0], 0, 0, h / viewBox[1], w / 2, h / 2);
    context.save();
    try {
      paint(context, motion.matches ? 0.18 : phase, paintOptions);
    } finally {
      context.restore();
    }
  }

  function tick(now) {
    frame = 0;
    if (previousTime !== null) phase = (phase + (now - previousTime) / (1000 * options.period)) % 1;
    previousTime = now;
    draw();
    frame = view.requestAnimationFrame(tick);
  }
  function schedule() {
    const running =
      animated &&
      context &&
      !disposed &&
      !paused &&
      visible &&
      !doc.hidden &&
      !motion.matches &&
      !contrast.matches;
    if (running && !frame) frame = view.requestAnimationFrame(tick);
    if (!running) {
      if (frame) view.cancelAnimationFrame(frame);
      frame = 0;
      previousTime = null;
    }
  }
  function refresh() {
    if (disposed) return;
    presentation();
    draw();
    schedule();
  }
  const resize = new view.ResizeObserver(draw);
  resize.observe(root);
  const observer =
    view.IntersectionObserver &&
    new view.IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
  observer?.observe(root);
  motion.addEventListener('change', refresh);
  contrast.addEventListener('change', refresh);
  doc.addEventListener('visibilitychange', schedule);
  refresh();

  function setPaused(value) {
    if (disposed) return;
    paused = value;
    schedule();
  }
  function setProgress(value) {
    if (disposed || typeof value !== 'number' || !Number.isFinite(value)) return;
    options = contract.normalize({ ...options, progress: value });
    refresh();
  }
  function destroy() {
    disposed = true;
    schedule();
    resize.disconnect();
    observer?.disconnect();
    motion.removeEventListener('change', refresh);
    contrast.removeEventListener('change', refresh);
    doc.removeEventListener('visibilitychange', schedule);
    root.remove();
  }
  return Object.freeze({
    ready: Promise.resolve(),
    async update(next) {
      if (disposed) return;
      options = contract.normalize({ ...options, ...next });
      refresh();
    },
    ...(animated
      ? {
          pause: () => setPaused(true),
          play: () => setPaused(false),
          togglePause: () => setPaused(!paused),
        }
      : {}),
    setProgress,
    getState: () => ({
      options: { ...options },
      phase,
      paused,
      running: Boolean(frame),
      reducedMotion: motion.matches,
      destroyed: disposed,
    }),
    destroy,
  });
}
