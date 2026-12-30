export function errorMessage(error, fallback) {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && typeof error.message === 'string') {
    return error.message
  }
  if (typeof error === 'string' && error.trim()) return error
  return fallback
}
