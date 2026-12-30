export const TAU = 2 * Math.PI;
export const wrap = (value) => value - Math.floor(value);
export const wave = (turns) => (1 - Math.cos(TAU * turns)) / 2;
export const polar = (radius, angle) => [radius * Math.cos(angle), radius * Math.sin(angle)];

export function mix(a, b, amount) {
  const t = Math.max(0, Math.min(1, amount));
  const from = parseInt(a.slice(1), 16),
    to = parseInt(b.slice(1), 16);
  const channel = (shift) => Math.round(((from >> shift) & 255) * (1 - t) + ((to >> shift) & 255) * t);
  return 'rgb(' + [channel(16), channel(8), channel(0)].join(',') + ')';
}
export function line(ctx, points, color, width, closed = false) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  if (closed) ctx.closePath();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.stroke();
}
export function face(ctx, points, color) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
export function arc(ctx, x, y, radius, start, end, color, width) {
  ctx.beginPath();
  ctx.arc(x, y, radius, start, end);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}
export function dot(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}
export function pill(ctx, x, y, width, height, radius, color) {
  if (width <= 0 || height <= 0) return;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, Math.min(radius, width / 2, height / 2));
  ctx.fillStyle = color;
  ctx.fill();
}
