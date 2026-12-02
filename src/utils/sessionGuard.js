// Ends a staff / lender session cleanly when the server says it's over.
//
// Staff and lender pages keep their lists in memory but read the sign-in
// token from storage on every request. When that token is gone (signed out
// in another tab) or expired, the page used to stay up and show raw errors
// like "No token provided". Now any 401 from our API on those pages signs
// the person out and takes them to the sign-in page with the reason.

export const SESSION_ENDED_EVENT = "doclocker:staff-session-ended";
const NOTICE_KEY = "doclocker_session_notice";

const STAFF_PAGES = /^\/(admin|banker-portal)(\/|$)/;
// 401s that are answers, not a lost session: a wrong password at sign-in,
// or a wrong current password when changing it.
const NOT_A_SESSION_ERROR = /\/api\/(auth\/|admins\/password)/;
const API_URL = import.meta.env.VITE_API_URL ?? "";

let installed = false;

export function installSessionGuard() {
  if (installed || typeof window === "undefined" || !window.fetch) return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await original(input, init);
    try {
      if (res.status !== 401 || !STAFF_PAGES.test(window.location.pathname)) return res;
      const url = typeof input === "string" ? input : input?.url || "";
      const ours = url.startsWith("/api/") || (API_URL && url.startsWith(API_URL)) || /\/api\//.test(url);
      if (!ours || NOT_A_SESSION_ERROR.test(url)) return res;
      const body = await res.clone().json().catch(() => ({}));
      if (body.applicantSignIn) return res; // a student's own session, not staff
      endStaffSession(body.error);
    } catch { /* never let the guard break a request */ }
    return res;
  };
}

// The technical reasons read better as one plain sentence.
function friendly(reason) {
  if (!reason || /token|sign in again/i.test(reason)) return "Your session has ended. Please sign in again.";
  return reason; // e.g. "This account has been disabled"
}

let ending = false;
export function endStaffSession(reason) {
  if (ending) return;
  ending = true;
  try { sessionStorage.setItem(NOTICE_KEY, friendly(reason)); } catch { /* storage blocked */ }
  window.dispatchEvent(new CustomEvent(SESSION_ENDED_EVENT));
  setTimeout(() => { ending = false; }, 2000);
}

// For the sign-in page: why the person was sent here. Read it, then clear
// it once shown, so it appears once.
export function peekSessionNotice() {
  try { return sessionStorage.getItem(NOTICE_KEY) || ""; } catch { return ""; }
}
export function clearSessionNotice() {
  try { sessionStorage.removeItem(NOTICE_KEY); } catch { /* storage blocked */ }
}
