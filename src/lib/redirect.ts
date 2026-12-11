/**
 * Only allow same-origin relative redirects (guards ?next= against open redirects).
 * Rejects control characters and backslashes (browsers strip/normalise them, so
 * "/\t/evil.com" would otherwise become "//evil.com") and validates the parsed URL.
 */
export function safeNext(next: string | null | undefined) {
  if (!next || /[\u0000-\u001F\u007F\\]/.test(next)) return "/";
  if (!next.startsWith("/") || next.startsWith("//")) return "/";
  try {
    const base = "http://localhost";
    const url = new URL(next, base);
    if (url.origin !== base) return "/";
    // Re-check after normalisation: dot segments can collapse into "//host"
    // (e.g. "/.//evil.com" -> "//evil.com"), which browsers treat as a new origin.
    const out = url.pathname + url.search + url.hash;
    if (!out.startsWith("/") || out.startsWith("//") || out.startsWith("/\\")) return "/";
    return out;
  } catch {
    return "/";
  }
}
