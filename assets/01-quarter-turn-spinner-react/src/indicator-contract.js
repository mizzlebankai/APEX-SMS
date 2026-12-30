const readouts = [
  { value: 'off', label: 'Off' },
  { value: 'loading', label: 'Loading' },
  { value: 'up', label: 'Count up (0–100%)' },
  { value: 'down', label: 'Count down (100–0%)' },
];
const whenCounting = [
  { key: 'readout', operator: '!=', value: 'off' },
  { key: 'readout', operator: '!=', value: 'loading' },
];

export function indicatorPaintOptions(options) {
  return {
    ...options,
    showPercent: options.readout === 'up' || options.readout === 'down',
    displayPercent: options.readout === 'down' ? 100 - options.progress : options.progress,
  };
}

export function indicatorContract({
  id,
  title,
  width,
  height,
  ink,
  accent,
  period,
  progress,
  label,
  controls = [],
}) {
  const measured = progress !== undefined;
  const range = (key, label, value, min, max, unit = '', step = 1) => ({
    key,
    label,
    value,
    min,
    max,
    unit,
    step,
    type: 'range',
    numberInput: true,
  });
  const size = height
    ? [range('width', 'Width', width, 72, 960, 'px'), range('height', 'Height', height, 32, 400, 'px')]
    : [range('size', 'Size', width, 24, 600, 'px')];
  const shape = controls.map(([key, name, value, min, max, unit, step]) =>
    range(key, name, value, min, max, unit, step),
  );
  const groups = [
    {
      id: 'progress',
      title: 'Readout',
      fields: [
        {
          key: 'readout',
          label: 'Readout',
          type: 'select',
          value: measured ? 'up' : label ? 'loading' : 'off',
          options: readouts,
        },
        {
          ...range('progress', 'Progress', progress ?? 0, 0, 100, '%', 0.1),
          keepOnLookReset: true,
          ...(measured ? {} : { visibleWhen: whenCounting }),
        },
        ...(label
          ? [
              {
                key: 'label',
                label: 'Status label',
                type: 'text',
                maxLength: 20,
                value: label,
                visibleWhen: { key: 'readout', value: 'loading' },
              },
            ]
          : []),
      ],
    },
    { id: 'shape', title: 'Shape', fields: [...size, ...shape] },
    {
      id: 'colors',
      title: 'Colors',
      fields: [
        { key: 'ink', label: ink[0], type: 'color', value: ink[1] },
        ...(accent ? [{ key: 'accent', label: accent[0], type: 'color', value: accent[1] }] : []),
      ],
    },
  ];
  if (period)
    groups.push({
      id: 'motion',
      title: 'Motion',
      fields: [range('period', 'Loop duration', period, 0.75, 10, 's', 0.05)],
    });
  const fields = groups.flatMap((group) => group.fields);
  const defaults = Object.freeze(Object.fromEntries(fields.map((field) => [field.key, field.value])));
  function normalize(input = {}) {
    const result = { ...defaults };
    // Retain the percentage toggle from settings saved in the first loader preview.
    if (measured && input?.readout === undefined && typeof input?.showPercent === 'boolean') {
      result.readout = input.showPercent ? 'up' : 'off';
    }
    for (const field of fields) {
      const raw = input?.[field.key];
      if (field.type === 'range') {
        if (typeof raw !== 'number' && !(typeof raw === 'string' && raw.trim())) continue;
        const n = Number(raw);
        if (Number.isFinite(n))
          result[field.key] = Number(
            (Math.round(Math.max(field.min, Math.min(field.max, n)) / field.step) * field.step).toFixed(
              3,
            ),
          );
      } else if (field.type === 'color' && typeof raw === 'string' && /^#[a-f0-9]{6}$/i.test(raw)) {
        result[field.key] = raw.toLowerCase();
      } else if (field.type === 'select' && field.options.some((option) => option.value === raw)) {
        result[field.key] = raw;
      } else if (field.type === 'text' && typeof raw === 'string') {
        result[field.key] = Array.from(raw.trim()).slice(0, field.maxLength).join('');
      }
    }
    return result;
  }
  return Object.freeze({
    schemaVersion: 1,
    templateId: id,
    title,
    defaults,
    normalize,
    toRuntimeOptions: normalize,
    measured,
    groups: groups.map((group) => ({
      ...group,
      level: 'simple',
      fields: group.fields.map(({ value, ...field }) => field),
    })),
    presets: [],
    actions: [
      {
        id: 'preview-progress',
        label: 'Replay progress',
        ...(measured ? {} : { visibleWhen: whenCounting }),
      },
      ...(period ? [{ id: 'pause', label: 'Pause / Resume' }] : []),
    ],
  });
}
