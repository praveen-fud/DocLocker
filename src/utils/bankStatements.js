// The bank statements read for a student, with the figures lenders look at.
// Each one comes from our document reader (Backend services/documentReader.js,
// "bank_statement") and is kept on the student under extractions, keyed by
// the upload slot ("co_0.bank_stmt_6m").

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// Lenders usually want EMIs under about half of income (FOIR).
export const FOIR_LIMIT = 0.5;

// Who a statement (or return) belongs to, from its slot key.
export function ownerOf(key, student) {
  const m = /^co_(\d+)\./.exec(key);
  if (!m) return { label: "Student", index: null };
  const i = Number(m[1]);
  const info = student.personalInfo?.[`co_info_${i}`] || {};
  const name = [info.firstName, info.lastName].filter(Boolean).join(" ");
  return { label: name ? `Co-applicant ${i + 1} · ${name}` : `Co-applicant ${i + 1}`, short: name || `Co-applicant ${i + 1}`, relation: info.relation || info.relationship || "", index: i };
}

// The verdict for one statement: good / fair / risk, and why.
export function rateStatement(flat = {}) {
  const income = num(flat.avg_monthly_income) ?? 0;
  const foir = num(flat.foir);
  const bounces = num(flat.bounces) ?? 0;
  const afterEmi = num(flat.income_after_emi);
  const reasons = [];
  if (!income) reasons.push("No regular income credited");
  if (bounces >= 2) reasons.push(`${bounces} bounced payments`);
  else if (bounces === 1) reasons.push("1 bounced payment");
  if (foir !== null && foir > 0.55) reasons.push(`EMIs take ${Math.round(foir * 100)}% of income`);
  if (afterEmi !== null && afterEmi < 0) reasons.push("EMIs exceed income");
  if (flat.risk === "high") reasons.push("Reader marked it high risk");

  let status;
  if (!income || bounces >= 2 || (foir !== null && foir > 0.55) || (afterEmi !== null && afterEmi < 0) || flat.risk === "high") status = "risk";
  else if (flat.risk === "low" && !bounces && (foir === null || foir <= 0.4)) status = "good";
  else status = "fair";
  return { status, reasons };
}

// Room for a new EMI each month, keeping FOIR within the usual limit.
export function emiRoom(flat = {}) {
  const income = num(flat.avg_monthly_income);
  if (!income) return null;
  const emi = num(flat.monthly_emi_obligation) ?? num(flat.avg_monthly_emi) ?? 0;
  return Math.max(0, Math.round(income * FOIR_LIMIT - emi));
}

// Every statement read for this student, strongest income first.
// Also lists bank statements uploaded but not read yet (`pending`).
export function bankStatementsOf(student = {}) {
  const read = [];
  for (const [key, ex] of Object.entries(student.extractions || {})) {
    if (ex?.docType !== "bank_statement" || ex.flat?.document_type !== "bank_statement") continue;
    read.push({ key, owner: ownerOf(key, student), flat: ex.flat, flags: ex.flags || [], readAt: ex.readAt, rating: rateStatement(ex.flat), reconciled: num(ex.checks?.balance_reconciled_percent) });
  }
  read.sort((a, b) => (num(b.flat.avg_monthly_income) ?? 0) - (num(a.flat.avg_monthly_income) ?? 0));

  const pending = [];
  for (const [sectionKey, fields] of Object.entries(student.uploads || {})) {
    for (const [fieldId, rec] of Object.entries(fields || {})) {
      if (!rec || !/bank_?st(ate)?me?n?t|bank_stmt/i.test(fieldId)) continue;
      const key = `${sectionKey}.${fieldId}`;
      if (read.some((r) => r.key === key)) continue;
      pending.push({ key, docType: "bank_statement", sectionKey, fieldId, fileId: rec.id || rec.fileId, name: rec.name || rec.fileName || fieldId, owner: ownerOf(key, student) });
    }
  }
  return { read, pending };
}
