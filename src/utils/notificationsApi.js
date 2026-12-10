// In-app notifications (Backend/src/routes/notifications.js).
// Staff and lenders use /api/notifications; the student uses the same
// routes under /api/applicant with their PIN session.
import { callAPI } from "./adminApi";
import { applicantCall } from "./applicantApi";

const ok = (d, fallback) => {
  if (!d?.success) throw new Error(d?.error || fallback);
  return d;
};
const listQs = ({ before, unreadOnly } = {}) => {
  const p = new URLSearchParams();
  if (before) p.set("before", before);
  if (unreadOnly) p.set("unread", "1");
  const s = p.toString();
  return s ? `?${s}` : "";
};

// The same three calls for either side, so one component serves both.
export const staffNotifications = {
  list: async (opts) => ok(await callAPI("GET", `/api/notifications${listQs(opts)}`), "Couldn’t load your notifications."),
  unread: async () => (await callAPI("GET", "/api/notifications/unread"))?.unread || 0,
  markRead: async (body) => ok(await callAPI("POST", "/api/notifications/read", body), "Couldn’t update your notifications.").unread,
};

export const studentNotifications = {
  list: async (opts) => ok(await applicantCall("GET", `/api/applicant/notifications${listQs(opts)}`), "Couldn’t load your notifications."),
  unread: async () => (await applicantCall("GET", "/api/applicant/notifications/unread"))?.unread || 0,
  markRead: async (body) => ok(await applicantCall("POST", "/api/applicant/notifications/read", body), "Couldn’t update your notifications.").unread,
};
