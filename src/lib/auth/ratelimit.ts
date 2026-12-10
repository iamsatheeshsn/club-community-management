import "server-only";

// Simple in-memory limiter: max attempts per key per window (single-process deployments).
const hits = new Map<string, { count: number; reset: number }>();

export function tooManyAttempts(key: string, max = 8, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || entry.reset < now) {
    hits.set(key, { count: 1, reset: now + windowMs });
    return false;
  }
  entry.count++;
  return entry.count > max;
}

export function clearAttempts(key: string) {
  hits.delete(key);
}
