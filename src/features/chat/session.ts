const SESSION_KEY = 'shopflow-chat-session-id';
let memoryFallbackId: string | null = null;

function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sf-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{1,128}$/.test(existing)) {
      return existing;
    }
    const created = generateSessionId();
    window.sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    if (!memoryFallbackId) {
      memoryFallbackId = generateSessionId();
    }
    return memoryFallbackId;
  }
}

export function resetSessionId(): string {
  const created = generateSessionId();
  memoryFallbackId = created;
  try {
    window.sessionStorage.setItem(SESSION_KEY, created);
  } catch {
    // Fallback remains in memory if sessionStorage is blocked
  }
  return created;
}
