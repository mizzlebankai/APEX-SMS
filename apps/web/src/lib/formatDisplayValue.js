export function formatDisplayValue(value) {
  if (value === null || value === undefined || value === '') return ''
  const knownLabels = {
    in_app: 'In-app',
    sms: 'SMS',
    email: 'Email',
  }
  const normalized = String(value).trim().toLowerCase()
  if (knownLabels[normalized]) return knownLabels[normalized]
  return normalized
    .replaceAll('_', ' ')
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
}
