// The income tax returns read for a student, with what a loan officer looks
// for: income by year, whether each return was filed on time and verified,
// tax still due and the reader's flags. Each one comes from our document
// reader (Backend services/documentReader.js, "itr") and is kept on the
// student under extractions, keyed by the upload slot ("co_0.itr_y1").
import { ownerOf } from "./bankStatements.js";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const text = (v) => String(v ?? "").trim();

// Upload slots that hold a return: itr_y1… (self-employed), form16_itr_y1…
// (salaried). Extra pages of a slot are stored as itr_y1_1, itr_y1_2.
const ITR_SLOT = /^(?:form16_)?itr_y\d+$/;

// Yearly income on the return: taxable total income, else GTI, else
// Form 16 salary.
export function yearlyIncome(flat = {}) {
  return num(flat.taxable_total_income) ?? num(flat.gross_total_income) ?? num(flat.annual_salary)
    ?? (num(flat.monthly_income) !== null ? flat.monthly_income * 12 : null);
}

// "No - 3 months after the due date" → the part after "No".
const lateBy = (v) => text(v).replace(/^no\b[\s\-–:]*/i, "");

// The verdict for one return: good / fair / risk, and why.
export function rateReturn(flat = {}, flags = []) {
  const risks = [];
  const cautions = [];
  const onTime = text(flat.filed_on_time);
  const under = text(flat.filed_under);
  const verified = text(flat.e_verified);
  if (/^no\b/i.test(verified)) risks.push("Not e-verified — an unverified return isn't valid");
  else if (/not shown/i.test(verified)) cautions.push("Verification not shown on the file");
  if (/^no\b/i.test(onTime)) cautions.push(`Filed late${lateBy(onTime) ? ` (${lateBy(onTime)})` : ""}`);
  if (/139\s*\(8A\)/i.test(under)) cautions.push("Updated return (ITR-U) — filed later to add income");
  else if (/139\s*\(4\)/i.test(under)) cautions.push("Belated return");
  const due = num(flat.outstanding_tax_due);
  if (due && due > 0) cautions.push(`₹${Math.round(due).toLocaleString("en-IN")} tax still due`);
  if (yearlyIncome(flat) === null) cautions.push("Income not read from the file");
  for (const f of flags) if (f?.level === "high" && f.text) risks.push(f.text.replace(/^./, (c) => c.toUpperCase()));
  const status = risks.length ? "risk" : cautions.length ? "fair" : "good";
  return { status, reasons: [...risks, ...cautions] };
}

// "2025-26" → 2025, for sorting
const ayStart = (ay) => Number(String(ay || "").slice(0, 4)) || 0;

// Every return read for this student, grouped by person (the strongest
// latest income first), each person's years newest first. Also lists
// returns uploaded but not read yet (`pending`).
export function itrReturnsOf(student = {}) {
  const byOwner = new Map();
  for (const [key, ex] of Object.entries(student.extractions || {})) {
    if (ex?.docType !== "itr" || ex.flat?.document_type !== "itr") continue;
    const owner = ownerOf(key, student);
    const id = owner.index ?? "student";
    if (!byOwner.has(id)) byOwner.set(id, { owner, returns: [] });
    const flags = ex.flags || [];
    byOwner.get(id).returns.push({
      key, flat: ex.flat, flags, readAt: ex.readAt, review: ex.review || {},
      acknowledgementOnly: ex.acknowledgementOnly ?? null, form16: ex.form16 || null,
      income: yearlyIncome(ex.flat), rating: rateReturn(ex.flat, flags),
    });
  }
  const people = [...byOwner.values()].map((p) => {
    const returns = p.returns.sort((a, b) => ayStart(b.flat.assessment_year) - ayStart(a.flat.assessment_year));
    const latest = returns[0];
    const previous = returns.find((r) => r !== latest && r.income !== null && ayStart(r.flat.assessment_year) < ayStart(latest.flat.assessment_year));
    const growth = latest.income && previous?.income ? (latest.income - previous.income) / previous.income : null;
    return { ...p, returns, latest, previous: previous || null, growth };
  }).sort((a, b) => (b.latest.income ?? 0) - (a.latest.income ?? 0));

  const read = new Set(people.flatMap((p) => p.returns.map((r) => r.key)));
  const pending = [];
  for (const [sectionKey, fields] of Object.entries(student.uploads || {})) {
    for (const [fieldId, rec] of Object.entries(fields || {})) {
      if (!rec || !ITR_SLOT.test(fieldId)) continue;
      const key = `${sectionKey}.${fieldId}`;
      if (read.has(key)) continue;
      // The slot's other pages, read together with the first
      const pages = Object.entries(fields).filter(([k, v]) => v && k.startsWith(`${fieldId}_`) && /^\d+$/.test(k.slice(fieldId.length + 1)));
      const fileIds = [rec, ...pages.map(([, v]) => v)].map((r) => r.id || r.fileId).filter(Boolean);
      pending.push({
        key, docType: "itr", sectionKey, fieldId, fileId: fileIds[0], fileIds,
        name: rec.name || rec.fileName || fieldId, owner: ownerOf(key, student),
      });
    }
  }
  return { people, pending };
}
