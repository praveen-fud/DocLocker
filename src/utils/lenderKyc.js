// Lender KYC: the details we keep about each lender contact, and their ID /
// authorisation documents. Mirrors Backend/src/services/lenderProfiles.js.
import { callAPI, getToken } from "./adminApi";

const API_URL = import.meta.env.VITE_API_URL ?? "";

export const DOC_KINDS = [
  { value: "employee_id", label: "Employee ID card", proof: true },
  { value: "authorisation_letter", label: "Authorisation letter", proof: true, hint: "From the lender, naming this contact" },
  { value: "business_card", label: "Business card" },
  { value: "other", label: "Other document" },
];
export const docKindLabel = (v) => DOC_KINDS.find((k) => k.value === v)?.label || v;
// Mid-sentence form: "employee ID card", "authorisation letter"
export const docKindPhrase = (v) => docKindLabel(v).replace(/^./, (c) => c.toLowerCase());
export const DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp";
export const MAX_DOC_BYTES = 10 * 1024 * 1024;

export const PRODUCT_TYPES = [
  { value: "secured", label: "Secured" },
  { value: "unsecured", label: "Unsecured" },
];

// The contact person is the lender account itself (its Full name), so the
// form doesn't ask for their name twice.
export const emptyProfile = () => ({
  designation: "", branchName: "", city: "", branchAddress: "", pincode: "", latitude: null, longitude: null,
  mobile: "", landline: "", lenderCode: "", products: { types: [], countries: "", courses: "" }, notes: "",
});

const digits = (v) => String(v || "").replace(/\D/g, "");

// The first thing to fix, or null. Same rules as the server.
export function profileProblem(p) {
  if (!String(p.designation || "").trim()) return "Enter the contact’s designation or role.";
  if (!String(p.branchName || "").trim()) return "Enter the branch name.";
  if (!String(p.city || "").trim()) return "Enter the branch city.";
  const m = digits(p.mobile).replace(/^91(?=\d{10}$)/, "");
  if (!/^[6-9]\d{9}$/.test(m)) return "Enter a valid 10-digit mobile number.";
  if (p.landline && !/^[0-9+()\-\s]{6,30}$/.test(p.landline)) return "Enter the landline as digits only (with the STD code).";
  if (p.pincode && !/^[1-9][0-9]{5}$/.test(String(p.pincode).trim())) return "Enter a 6-digit PIN code.";
  return null;
}

export function fileProblem(file) {
  if (!file) return "Choose a file.";
  if (!/\.(pdf|jpe?g|png|webp)$/i.test(file.name)) return "Upload a PDF, JPG, PNG or WEBP file.";
  if (file.size > MAX_DOC_BYTES) return "The file is over 10 MB.";
  return null;
}

export const fetchLenderProfile = (id) => callAPI("GET", `/api/admins/${encodeURIComponent(id)}/lender-profile`);
export const saveLenderProfile = (id, profile) => callAPI("PUT", `/api/admins/${encodeURIComponent(id)}/lender-profile`, profile);
export const removeLenderDocument = (id, docId) => callAPI("DELETE", `/api/admins/${encodeURIComponent(id)}/lender-documents/${encodeURIComponent(docId)}`);

// Staff send a document back; the lender must upload a new one.
export const REJECT_REASONS = [
  { value: "blank", label: "Blank or empty image", hint: "The file opens but shows nothing" },
  { value: "unreadable", label: "Blurry or unreadable", hint: "Name, photo or details can't be read" },
  { value: "wrong_document", label: "Wrong document", hint: "Not the ID or letter it was uploaded as" },
  { value: "incomplete", label: "Cut off or incomplete", hint: "Part of the card or page is missing" },
  { value: "name_mismatch", label: "Name does not match", hint: "The name differs from the lender contact" },
  { value: "expired", label: "Expired", hint: "The ID or letter is no longer valid" },
  { value: "other", label: "Other", hint: "Explain in the note" },
];
export const rejectLenderDocument = (id, docId, reason, note) =>
  callAPI("POST", `/api/admins/${encodeURIComponent(id)}/lender-documents/${encodeURIComponent(docId)}/reject`, { reason, note });
export const undoRejectLenderDocument = (id, docId) =>
  callAPI("DELETE", `/api/admins/${encodeURIComponent(id)}/lender-documents/${encodeURIComponent(docId)}/reject`);

export async function uploadLenderDocument(id, kind, file) {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);
  const token = getToken();
  const res = await fetch(`${API_URL}/api/admins/${encodeURIComponent(id)}/lender-documents`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  try { return await res.json(); } catch { return { success: false, error: `Upload failed (${res.status})` }; }
}

// Opens a document in a new tab (view) or saves it (download). The sign-in
// token stays in the header, never in a link.
export async function openLenderDocument(id, doc, { download = false } = {}) {
  const token = getToken();
  const res = await fetch(
    `${API_URL}/api/admins/${encodeURIComponent(id)}/lender-documents/${encodeURIComponent(doc.id)}${download ? "?mode=download" : ""}`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Couldn’t open the document.");
  }
  const url = URL.createObjectURL(await res.blob());
  if (download) {
    const a = document.createElement("a");
    a.href = url;
    a.download = doc.name || "document";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, "_blank", "noopener");
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// The document's bytes, for showing it inside DocLocker (the viewer makes an
// object URL from it). Each open is recorded in the audit log by the server.
export async function fetchLenderDocumentBlob(id, doc) {
  const token = getToken();
  const res = await fetch(`${API_URL}/api/admins/${encodeURIComponent(id)}/lender-documents/${encodeURIComponent(doc.id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Couldn’t open the document.");
  }
  return res.blob();
}
