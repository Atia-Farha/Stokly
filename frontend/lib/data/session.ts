/**
 * Browser session for the frontend-only build. A backend integration would
 * store its access token here instead of the demo session id.
 */
const SESSION_KEY = 'stokly-session';

export function hasSession() {
    if (typeof window === 'undefined') return false;
    return !!localStorage.getItem(SESSION_KEY);
}

export function startSession(id: string) {
    localStorage.setItem(SESSION_KEY, id);
}

export function endSession() {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(SESSION_KEY);
}
