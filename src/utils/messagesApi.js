// Application messages for staff and lenders (Backend/src/routes/messages.js).
// The student's side lives in applicantApi.js.
import { callAPI } from "./adminApi";

const base = (studentKey) => `/api/students/${encodeURIComponent(studentKey)}/messages`;
const ok = (d, fallback) => {
  if (!d?.success) throw new Error(d?.error || fallback);
  return d;
};
const qs = ({ channel, lender = "" }) => `?channel=${encodeURIComponent(channel)}&lender=${encodeURIComponent(lender)}`;

export const fetchThreads = async (studentKey) =>
  ok(await callAPI("GET", `${base(studentKey)}/threads`), "Couldn’t load the conversations.").threads || [];
export const fetchThread = async (studentKey, thread) =>
  ok(await callAPI("GET", `${base(studentKey)}${qs(thread)}`), "Couldn’t load the messages.");
export const postThreadMessage = async (studentKey, thread, { kind, body }) =>
  ok(await callAPI("POST", base(studentKey), { ...thread, kind, body }), "The message wasn’t sent.").message;
export const markThreadRead = (studentKey, thread) =>
  callAPI("POST", `${base(studentKey)}/read`, thread).catch(() => {});

// Message types, in the order offered
export const KIND_LABELS = {
  message: "Message",
  query: "Query",
  document_request: "Document request",
  status: "Status update",
  decision: "Decision",
};
export const STAFF_KINDS = ["message", "query", "document_request", "status"];
export const LENDER_KINDS = ["message", "query", "document_request", "decision"];
