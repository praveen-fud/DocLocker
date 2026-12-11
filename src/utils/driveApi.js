// Express.js backend API client.
// VITE_API_URL: in local dev, set to http://localhost:3001
// In Vercel production: leave unset (or set to "") — requests go through Vercel's /api proxy
// which rewrites to Railway server-side, so the mobile never needs to reach Railway directly.

import { companyHeaders } from './company';
import { applicantHeaders } from './applicantApi';

const API_URL = import.meta.env.VITE_API_URL ?? '';

// ── Auth header helper ────────────────────────────────────────────────────────
// Staff send their token; students their PIN session and the company of
// their signup link.
function getAuthHeaders() {
  try {
    const raw = localStorage.getItem('abroad_admin_session');
    const { token } = raw ? JSON.parse(raw) : {};
    if (token) return { Authorization: `Bearer ${token}` };
  } catch { /* fall through to the student's session */ }
  return { ...companyHeaders(), ...applicantHeaders() };
}

// Staff working on a student's file use the staff routes.
function hasStaffSession() {
  try {
    return Boolean(JSON.parse(localStorage.getItem('abroad_admin_session') || 'null')?.token);
  } catch {
    return false;
  }
}

// ── Core POST ─────────────────────────────────────────────────────────────────
async function apiPost(path, body) {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  let data;
  try { data = await res.json(); } catch { throw new Error('Bad JSON response from API'); }
  if (!data.success) throw new Error(data.error || 'API returned failure');
  return data;
}

// ── Core GET ──────────────────────────────────────────────────────────────────
async function apiGet(path, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const url = `${API_URL}${path}${qs ? '?' + qs : ''}`;
  const res = await fetch(url, { headers: getAuthHeaders(), signal: AbortSignal.timeout(15000) });
  let data;
  try { data = await res.json(); } catch { throw new Error('Bad JSON response from API'); }
  if (!data.success) throw new Error(data.error || 'API GET failed');
  return data;
}

// ── Core DELETE ───────────────────────────────────────────────────────────────
async function apiDelete(path, body = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  let data;
  try { data = await res.json(); } catch { throw new Error('Bad JSON response from API'); }
  if (!data.success) throw new Error(data.error || 'API DELETE failed');
  return data;
}

// ── Core PUT ──────────────────────────────────────────────────────────────────
async function apiPut(path, body = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  let data;
  try { data = await res.json(); } catch { throw new Error('Bad JSON response from API'); }
  if (!data.success) throw new Error(data.error || 'API PUT failed');
  return data;
}

// ── Change own password (any logged-in role) ───────────────────────────────────
export async function changeOwnPassword(currentPassword, newPassword) {
  return apiPut('/api/admins/password', { currentPassword, newPassword });
}

// ── Folder key ────────────────────────────────────────────────────────────────
export function buildFolderKey(name, identifier = '') {
  const safeName = (name || 'Unknown').trim();
  const safeId = (identifier || '').trim().replace(/[^a-zA-Z0-9@._+-]/g, '');
  return safeId ? `${safeName}__${safeId}` : safeName;
}

// ── Upload a file (multipart — no base64 overhead) ───────────────────────────
// When no admin JWT exists (student self-service), uses /api/student-upload
// which validates via the student's email/phone identifier instead.
// skipOcr: set when the file will be read by our own document model, so
// the backend skips its Drive OCR + regex parse. ID and certificate slots
// are checked and read by the server before saving (see `reader` below).
export async function uploadDocument({ studentName, studentIdentifier, subFolder, fileName, file, onProgress, skipOcr = false }) {
  const ext = file.name.split('.').pop().toLowerCase();
  const finalName = `${fileName}.${ext}`;
  const authHeaders = getAuthHeaders();
  const hasAdminToken = hasStaffSession();

  if (onProgress) onProgress(10);

  const formData = new FormData();
  formData.append('file', file);
  formData.append('subFolder', subFolder.trim());
  formData.append('fileName', finalName);
  if (skipOcr) formData.append('skipOcr', '1');

  let endpoint;
  if (hasAdminToken) {
    // Staff upload — uses folder key, JWT auth
    formData.append('studentName', buildFolderKey(studentName, studentIdentifier));
    endpoint = '/api/upload';
  } else {
    // Student self-service — the application comes from their PIN session
    endpoint = '/api/student-upload';
  }

  if (onProgress) onProgress(40);

  const res = await fetch(`${API_URL}${endpoint}`, {
    method: 'POST',
    headers: authHeaders,
    body: formData,
    // ID and certificate slots are read by our document model before
    // they're saved, which can take a while for large scans.
    signal: AbortSignal.timeout(150000),
  });

  let data;
  try { data = await res.json(); } catch { throw new Error('Bad JSON from upload API'); }
  if (!data.success) {
    const err = new Error(data.error || 'Upload failed');
    // The wrong document for this slot — nothing was saved.
    err.rejected = Boolean(data.rejected);
    throw err;
  }

  if (onProgress) onProgress(100);

  // `reader` (ID / certificate slots only): { gate, extraction, parsedData }
  // from the check done before saving. Not part of the stored upload record.
  return {
    id: data.fileId, name: data.fileName, webViewLink: data.webViewLink, parsedData: data.parsedData || null,
    reader: data.reader || null,
  };
}

// ── Save student metadata ─────────────────────────────────────────────────────
// Staff path: fire-and-forget (folder already exists, JWT auth).
// Student path: returns a Promise so callers can await folder creation.
// throwOnError: opt in to a Promise that settles with the real outcome (and
// rejects on failure) so the caller can show an honest "Saved" / "Couldn't
// save" state. Without it, failures are logged and swallowed as before.
// base: the copy of the record this editor started from. With it the server
// applies only this editor's own changes on top of what is stored now, so a
// save never wipes newer work by someone else (Backend services/recordMerge.js).
export function saveStudentMeta(studentName, meta, studentIdentifier = '', { throwOnError = false, base } = {}) {
  const baseJson = base ? { baseJson: JSON.stringify(base) } : {};
  const hasAdminToken = hasStaffSession();
  const swallow = (label) => (e) => {
    console.warn(`[DriveSync] ${label} failed${throwOnError ? '' : ' silently'}:`, e.message);
    if (throwOnError) throw e;
  };
  if (hasAdminToken) {
    const folderKey = buildFolderKey(studentName, studentIdentifier);
    const req = apiPost('/api/meta', { studentName: folderKey, metaJson: JSON.stringify(meta), ...baseJson })
      .catch(swallow('saveMeta'));
    return throwOnError ? req : Promise.resolve();
  } else {
    // The application comes from the applicant's PIN session.
    return apiPost('/api/student-meta', { metaJson: JSON.stringify(meta), ...baseJson })
      .catch(swallow('student-meta'));
  }
}

// ── List all students ─────────────────────────────────────────────────────────
export async function getAllStudentsFromDrive() {
  try {
    const data = await apiGet('/api/students');
    return data.students || [];
  } catch (e) {
    console.warn('getAllStudentsFromDrive failed:', e.message);
    return [];
  }
}

// Extract the Drive folder ID from a webViewLink, e.g.
// "https://drive.google.com/drive/folders/<id>?usp=drivesdk" -> "<id>"
function folderIdFromUrl(url) {
  const m = /\/folders\/([a-zA-Z0-9_-]+)/.exec(url || '');
  return m ? m[1] : null;
}

// ── Delete student ────────────────────────────────────────────────────────────
// Called only from the Admin panel to permanently remove another student's
// Drive folder — must propagate failures so the caller doesn't optimistically
// remove the row from its own list when the backend delete actually failed.
//
// Prefers folderId (extracted from the student's own driveUrl, so it's the
// exact folder shown in the UI) over reconstructing the folder name from
// studentName + studentIdentifier — that reconstruction can silently mismatch
// the real Drive folder name (whitespace/casing drift, older naming scheme),
// which previously made deletes no-op while still looking successful.
//
// Railway-stored students have no Drive folder; they're deleted by their
// own student key instead.
export async function deleteStudent(studentName, studentIdentifier = '', driveUrl = '', railwayStudentKey = '') {
  if (railwayStudentKey) {
    await apiDelete('/api/students', { studentKey: railwayStudentKey });
    return;
  }
  const folderId = folderIdFromUrl(driveUrl);
  if (folderId) {
    await apiDelete('/api/students', { folderId });
    return;
  }
  const folderKey = buildFolderKey(studentName, studentIdentifier);
  await apiDelete('/api/students', { studentName: folderKey });
}

// ── Structured document listing for a student, grouped by section ─────────────
// (staff: any student; banker: only students they've been granted access to —
// enforced server-side, so a denied/revoked banker gets a clear error here)
export async function getStudentFiles(studentName, studentIdentifier = '') {
  const folderKey = buildFolderKey(studentName, studentIdentifier);
  const data = await apiGet(`/api/students/${encodeURIComponent(folderKey)}/files`);
  return data.groups || {};
}

// ── Documents: view in the app, download with a one-time link ─────────────────
// The login token never goes into a URL. Viewing fetches the file with the
// Authorization header and hands back a Blob for the in-app viewer; a
// download asks the backend for a one-time link (2 minutes, that file only)
// so the browser can save it natively. Every open is recorded server-side.

// thumbnail: the small profile photo in the staff student list — not
// recorded as a document view (it loads for every row on every visit).
export async function fetchFileBlob(fileId, { thumbnail = false } = {}) {
  const params = new URLSearchParams({ mode: 'view' });
  if (thumbnail) params.set('purpose', 'thumbnail');
  const res = await fetch(`${API_URL}/api/files/${encodeURIComponent(fileId)}/content?${params}`, {
    headers: getAuthHeaders(),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) {
    let message = `Could not open the document (${res.status})`;
    try { message = (await res.json()).error || message; } catch { /* not JSON */ }
    throw new Error(message);
  }
  return res.blob();
}

function startBrowserDownload(path) {
  const a = document.createElement('a');
  a.href = `${API_URL}${path}`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadFile(fileId) {
  const { url } = await apiPost(`/api/files/${encodeURIComponent(fileId)}/download-link`, {});
  startBrowserDownload(url);
}

// ── Update student loan status (admin / advisor / banker with access) ─────────
// disbursement: { processingFee, interestRate, loanAmount, tenureMonths, insuranceAmount }
// — required by the backend when loanStatus is "disbursed", ignored otherwise.
export async function updateLoanStatus(studentName, studentIdentifier, loanStatus, loanRemark = '', disbursement = null) {
  const folderKey = buildFolderKey(studentName, studentIdentifier || '');
  const body = { loanStatus, loanRemark };
  if (disbursement) body.disbursement = disbursement;
  return apiPut(`/api/students/${encodeURIComponent(folderKey)}/loan-status`, body);
}

// ── Sanction letter (staff, or a lender the student is shared with) ───────────
// Saved to Loan_Documents and recorded on the student →
// { fileId, name, uploadedBy, uploadedAt }
export async function uploadSanctionLetter(studentName, studentIdentifier, file) {
  const folderKey = buildFolderKey(studentName, studentIdentifier || '');
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_URL}/api/students/${encodeURIComponent(folderKey)}/sanction-letter`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: formData,
    signal: AbortSignal.timeout(120000),
  });
  let data;
  try { data = await res.json(); } catch { throw new Error('Bad JSON from the sanction letter upload'); }
  if (!data.success) throw new Error(data.error || 'The sanction letter was not uploaded');
  return data.sanctionLetter;
}

// ── Recover student meta from the Summary PDF via OCR + Claude ───────────────
export async function recoverMetaFromPdf(studentName, studentIdentifier = '') {
  const folderKey = buildFolderKey(studentName, studentIdentifier);
  return apiPost(`/api/students/${encodeURIComponent(folderKey)}/recover-meta`, {});
}

// ── Write a restored meta JSON back to Drive ──────────────────────────────────
export async function restoreMeta(studentName, studentIdentifier = '', meta) {
  const folderKey = buildFolderKey(studentName, studentIdentifier);
  return apiPost(`/api/students/${encodeURIComponent(folderKey)}/restore-meta`, { metaJson: JSON.stringify(meta) });
}

// ── Download all of a student's documents as a zip (one-time link) ───────────
export async function downloadAllFiles(studentName, studentIdentifier = '') {
  const folderKey = buildFolderKey(studentName, studentIdentifier);
  const { url } = await apiPost(`/api/students/${encodeURIComponent(folderKey)}/files/zip-link`, {});
  startBrowserDownload(url);
}

// ── Download chosen documents from any students as one zip (superadmin) ──────
// files: [{ id, path }] — path is where the file sits inside the zip.
export async function downloadBundle(files, label) {
  const { url } = await apiPost('/api/files/zip-link', { files, label });
  startBrowserDownload(url);
}

// ── Document reader — certificate / passport / Aadhaar / PAN extraction ───────
// Proxies through our backend (not called directly from the browser) so the
// third-party service URL, timeout and rate limiting all live server-side.
// Pure verification tool: nothing here is saved to Drive or attached to a
// student record — the caller decides what, if anything, to do with the result.
export async function extractDocument(docType, files, { consent } = {}) {
  const formData = new FormData();
  formData.append('doc_type', docType);
  if (consent) formData.append('consent', 'yes');
  files.forEach((f) => formData.append('files', f));

  const res = await fetch(`${API_URL}/api/document-reader/extract`, {
    method: 'POST',
    headers: getAuthHeaders(), // no Content-Type — the browser sets the multipart boundary
    body: formData,
    signal: AbortSignal.timeout(125000),
  });
  let data;
  try { data = await res.json(); } catch { throw new Error('Bad JSON response from document reader'); }
  if (!data.success) throw new Error(data.error || 'Extraction failed');
  return data.result;
}

// Bank statements can take many minutes to read, so they run as a job: start
// it, then ask for the result until it's ready (onTick gets the seconds so
// far). password: a locked PDF's password — sent once, never stored here.
export async function extractDocumentInBackground(docType, files, { password, onTick } = {}) {
  const formData = new FormData();
  formData.append('doc_type', docType);
  if (password) formData.append('password', password);
  files.forEach((f) => formData.append('files', f));

  const res = await fetch(`${API_URL}/api/document-reader/jobs`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: formData,
    signal: AbortSignal.timeout(5 * 60 * 1000), // uploading up to 4 × 25 MB
  });
  const started = await res.json().catch(() => ({}));
  if (!started.success) throw new Error(started.error || 'Could not start reading the document');

  const deadline = Date.now() + 20 * 60 * 1000;
  let misses = 0;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 3000));
    let data;
    try {
      const poll = await fetch(`${API_URL}/api/document-reader/jobs/${encodeURIComponent(started.jobId)}`, {
        headers: getAuthHeaders(),
        signal: AbortSignal.timeout(20000),
      });
      data = await poll.json();
      misses = 0;
    } catch {
      // A dropped connection mid-read: keep asking for a while.
      if (++misses >= 10) throw new Error('Lost touch with the server while reading. Please try again.');
      continue;
    }
    if (!data.success) throw new Error(data.error || 'Extraction failed');
    if (data.status === 'done') return data.result;
    onTick?.(data.seconds);
  }
  throw new Error('Reading took too long. Try a clearer copy or fewer pages.');
}

// ── Document Reader access ───────────────────────────────────────────────────
// Lenders use the reader as a metered trial; staff use it freely.
// → { staff?, enabled, plan: 'trial'|'subscribed'|'staff', freeLimit, used, remaining (null = no limit), canRead, docTypes }
export async function getReaderAccess() {
  const res = await fetch(`${API_URL}/api/document-reader/access`, { headers: getAuthHeaders() });
  const data = await res.json().catch(() => ({}));
  if (!data.success) throw new Error(data.error || 'Could not check Document Reader access');
  return data.access;
}

// Superadmin: a lender's reader access and usage (byType, recent reads).
export async function getLenderReaderAccess(accountId) {
  const res = await fetch(`${API_URL}/api/document-reader/lenders/${encodeURIComponent(accountId)}/access`, { headers: getAuthHeaders() });
  const data = await res.json().catch(() => ({}));
  if (!data.success) throw new Error(data.error || 'Could not load Document Reader access');
  return data.access;
}

// Superadmin: change { enabled?, plan?, freeLimit? } for a lender.
export async function setLenderReaderAccess(accountId, change) {
  const res = await fetch(`${API_URL}/api/document-reader/lenders/${encodeURIComponent(accountId)}/access`, {
    method: 'PUT',
    headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.success) throw new Error(data.error || 'Could not save Document Reader access');
  return data.access;
}

// ── Audit log (superadmin only) ────────────────────────────────────────────────
// group: 'lender_access' for every lender-access action; search: part of a
// student's or lender's name; before: the last entry's id, for "Load more".
export async function getAuditLog({ action, actor, limit, group, search, before } = {}) {
  const params = {};
  if (action) params.action = action;
  if (actor) params.actor = actor;
  if (limit) params.limit = limit;
  if (group) params.group = group;
  if (search) params.search = search;
  if (before) params.before = before;
  const data = await apiGet('/api/audit', params);
  return { entries: data.entries || [], total: data.total || 0, more: Boolean(data.more) };
}

// ── Super admin: replace or delete one document in a student's file ─────────
// studentKey: the student's exact folder key (student.studentKey).
// Replace → the new upload record { id, name, webViewLink, parsedData }.
export async function replaceStudentDocument({ studentKey, fileId, file }) {
  const formData = new FormData();
  formData.append('studentName', studentKey);
  formData.append('fileId', fileId);
  formData.append('file', file);
  const res = await fetch(`${API_URL}/api/documents/replace`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: formData,
    signal: AbortSignal.timeout(150000),
  });
  const data = await res.json().catch(() => ({ success: false, error: `Replace failed (${res.status})` }));
  if (!data.success) {
    const err = new Error(data.error || 'Replace failed');
    err.rejected = Boolean(data.rejected);
    throw err;
  }
  return { id: data.fileId, name: data.fileName, webViewLink: data.webViewLink || null, parsedData: data.parsedData || null, reader: data.reader || null };
}

// Staff: read a bank statement already in the student's file → the analysis
// to keep on the student (extractions). password: for a locked PDF.
// docType: bank_statement (default) or itr; fileIds: every page of the slot.
export async function analyseStudentDocument({ studentKey, fileId, fileIds = [], docType = 'bank_statement', password = '' }) {
  const res = await fetch(`${API_URL}/api/documents/analyse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ studentName: studentKey, fileId, docType, ...(fileIds.length > 1 && { fileIds }), ...(password && { password }) }),
    signal: AbortSignal.timeout(10 * 60 * 1000),
  });
  const data = await res.json().catch(() => ({ success: false, error: `Couldn't read the document (${res.status})` }));
  if (!data.success) {
    const err = new Error(data.error || "Couldn't read the document");
    err.locked = Boolean(data.locked);
    throw err;
  }
  return data.extraction;
}

export async function deleteStudentDocument({ studentKey, fileId }) {
  const res = await fetch(`${API_URL}/api/documents/delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ studentName: studentKey, fileId }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({ success: false, error: `Delete failed (${res.status})` }));
  if (!data.success) throw new Error(data.error || 'Delete failed');
  return data.removed;
}
