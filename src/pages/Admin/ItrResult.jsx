// What the reader found in an income tax return (ITR-V, full return, Form
// 16…), laid out the way a loan officer checks it: whose return and which
// year, is it valid and on time, the income, then the detail. Used on the
// Document Reader page and the student profile. Fields: the reader's ITR
// guide ("ITR extraction API").
import { AlertTriangle, CheckCircle, FileText, ShieldAlert, XCircle } from "lucide-react";
import { rateReturn, yearlyIncome } from "../../utils/itrReturns";
import "./BankStatementResult.css";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const money = (v) => {
  const n = num(v);
  if (n === null) return "—";
  return `${n < 0 ? "−" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
};
const day = (v) => {
  if (!v) return "—";
  const d = new Date(`${v}T00:00:00`);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
const words = (k) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const has = (o) => o && typeof o === "object" && Object.keys(o).length > 0;
const sentence = (t) => String(t || "").replace(/^./, (c) => c.toUpperCase());

const VERDICT = {
  good: { cls: "low", title: "Looks fine", Icon: CheckCircle, note: "Filed on time and verified — usable as income proof." },
  fair: { cls: "medium", title: "Needs a look", Icon: AlertTriangle, note: "Usable, but a lender will ask about the points below." },
  risk: { cls: "high", title: "Problem", Icon: XCircle, note: "Lenders won't accept this as it stands — check with the student." },
};

// A list of label → value rows (only the values the return shows)
function Rows({ rows }) {
  const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== "—");
  if (!shown.length) return null;
  return (
    <div className="bks-table-wrap">
      <table className="bks-table">
        <tbody>
          {shown.map(([k, v]) => (
            <tr key={k}><td>{k}</td><td className="is-num"><strong>{v}</strong></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Amount rows from one of the return's nested objects
const amountRows = (o = {}, labels = {}) => Object.entries(o)
  .filter(([, v]) => v !== null && v !== "" && typeof v !== "object")
  .map(([k, v]) => [labels[k] || words(k), typeof v === "number" && !/percent/.test(k) ? money(v) : /percent/.test(k) ? `${v}%` : String(v)]);

export default function ItrResult({ flat = {}, flags = [], review = {}, form16 = null, challan = null, notes = "" }) {
  if (flat.document_type !== "itr") {
    const other = { gst_registration: "This is a GST registration certificate — it isn't income proof.", balance_sheet: "This is a CA balance sheet on its own — ask for the income tax return." };
    return (
      <div className="bks-problem is-wrong" role="alert">
        <AlertTriangle size={18} aria-hidden="true" />
        <p>{other[flat.document_type] || notes || "This doesn't look like an income tax return. Upload the ITR PDF from the e-filing portal."}</p>
      </div>
    );
  }

  const graded = flags.map((f) => (typeof f === "string" ? { level: null, text: f } : f));
  const rating = rateReturn(flat, graded);
  const v = VERDICT[rating.status];
  const income = yearlyIncome(flat);
  const reasons = Object.entries(review.reasons || {});
  const due = num(flat.outstanding_tax_due);
  const onTime = String(flat.filed_on_time || "");
  const verified = String(flat.e_verified || "");

  const figures = [
    { label: "Income a year", value: money(income), note: flat.taxable_total_income != null ? "Taxable total income" : flat.gross_total_income != null ? "Gross total income" : flat.annual_salary != null ? "Salary (Form 16)" : "Not printed", tone: "blue" },
    { label: "Income a month", value: money(flat.monthly_income), note: flat.source_of_income || "Source not shown", tone: "blue" },
    { label: "Tax after rebate", value: money(flat.tax_after_rebate), note: flat.tax?.total_taxes_paid != null ? `Paid ${money(flat.tax.total_taxes_paid)}` : "Tax on the income", tone: "blue" },
    { label: "Tax still due", value: money(due), note: due ? "Unpaid — ask the student" : "Nothing outstanding", tone: due ? "red" : "green" },
    { label: "Filed on time", value: /^yes/i.test(onTime) ? "Yes" : /^no\b/i.test(onTime) ? "Late" : "—", note: /^no\b/i.test(onTime) ? onTime.replace(/^no\b[\s\-–:]*/i, "") || "After the due date" : day(flat.filing_date), tone: /^no\b/i.test(onTime) ? "gold" : /^yes/i.test(onTime) ? "green" : "blue" },
    { label: "e-Verified", value: /^yes/i.test(verified) ? "Yes" : /^no\b/i.test(verified) ? "No" : "Not shown", note: verified.replace(/^(yes|no)\b[,\s]*/i, "") || "Check the return is verified", tone: /^yes/i.test(verified) ? "green" : /^no\b/i.test(verified) ? "red" : "gold" },
  ];

  return (
    <div className="bks">
      {/* Whose return, and which year */}
      <div className="bks-account">
        <span className="bks-account-icon" aria-hidden="true"><FileText size={20} /></span>
        <div className="bks-account-main">
          <strong>{flat.name || "Taxpayer name not read"}</strong>
          <span>{[flat.pan, flat.taxpayer_status, flat.itr_form].filter(Boolean).join(" · ") || "Details not read"}</span>
        </div>
        <div className="bks-account-period">
          <span>Assessment year</span>
          <strong>{flat.assessment_year ? `AY ${flat.assessment_year}` : "—"}{flat.financial_year ? ` (FY ${flat.financial_year})` : ""}</strong>
        </div>
      </div>

      <div className={`bks-risk is-${v.cls}`}>
        <v.Icon size={20} aria-hidden="true" className="bks-risk-icon" />
        <div>
          <strong>{v.title}</strong>
          <p>{v.note}</p>
          {(rating.reasons.length > 0 || graded.length > 0) && (
            <ul className="bks-flags">
              {[...new Set([...rating.reasons, ...graded.filter((f) => f.level !== "high").map((f) => f.text)])].map((t) => (
                <li key={t}><ShieldAlert size={13} aria-hidden="true" /> {sentence(t)}</li>
              ))}
            </ul>
          )}
          {reasons.length > 0 && (
            <ul className="bks-flags is-review">{reasons.map(([k, r]) => <li key={k}>{words(k)}: {Array.isArray(r) ? r.join("; ") : String(r)}</li>)}</ul>
          )}
        </div>
      </div>

      <dl className="bks-figures">
        {figures.map((f) => (
          <div key={f.label} className={`bks-figure is-${f.tone}`}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
            <span>{f.note}</span>
          </div>
        ))}
      </dl>

      <section className="bks-section">
        <h4>The return</h4>
        <Rows rows={[
          ["Form", flat.itr_form],
          ["Filed under", flat.filed_under],
          ["Filed on", flat.filing_date ? day(flat.filing_date) : ""],
          ["Acknowledgement no.", flat.acknowledgement_number],
          ["Gross total income", flat.gross_total_income != null ? money(flat.gross_total_income) : ""],
          ["Deductions (Chapter VI-A)", flat.total_deductions != null ? money(flat.total_deductions) : ""],
          ["Annual salary (Form 16)", flat.annual_salary != null ? money(flat.annual_salary) : ""],
          ["Late filing fee", num(flat.late_filing_fee) ? money(flat.late_filing_fee) : ""],
          ["Refund due", num(flat.refund_due) ? money(flat.refund_due) : ""],
          ["Father's name", flat.father_name],
          ["Date of birth", flat.date_of_birth ? day(flat.date_of_birth) : ""],
          ["Aadhaar", flat.aadhaar_last4],
          ["City / state", flat.city_state_pin],
        ]} />
      </section>

      {has(flat.income_heads) && (
        <section className="bks-section">
          <h4>Income by head</h4>
          <Rows rows={amountRows(flat.income_heads, { business_profession: "Business / profession", house_property: "House property", other_sources: "Other sources", capital_gains: "Capital gains" })} />
        </section>
      )}

      {(has(flat.business) || flat.business_turnover != null) && (
        <section className="bks-section">
          <h4>Business</h4>
          <Rows rows={[
            ...amountRows(flat.business?.identity || {}),
            ...amountRows(flat.business?.turnover || {}, { turnover_bank: "Turnover through bank", turnover_cash: "Turnover in cash", cash_share_percent: "Cash share" }),
            ...amountRows(flat.business?.income || {}, { presumptive_income_44ad: "Presumptive income (44AD)", profit_margin_percent: "Profit margin" }),
            ...(!has(flat.business) && flat.business_turnover != null ? [["Turnover", money(flat.business_turnover)]] : []),
            ...(flat.existing_business_loans != null ? [["Business loans (secured + unsecured)", money(flat.existing_business_loans)]] : []),
          ]} />
        </section>
      )}

      {has(flat.balance_sheet) && (
        <section className="bks-section">
          <h4>Balance sheet</h4>
          <Rows rows={[...amountRows(flat.balance_sheet.liabilities || {}), ...amountRows(flat.balance_sheet.assets || {})]} />
        </section>
      )}

      {has(form16) && (
        <section className="bks-section">
          <h4>Form 16</h4>
          <Rows rows={amountRows(form16, { salary_17_1: "Salary u/s 17(1)", employer_tan: "Employer TAN", period_from: "From", period_to: "To" })} />
        </section>
      )}

      {has(challan) && (
        <section className="bks-section">
          <h4>Tax challan</h4>
          <Rows rows={amountRows(challan, { date_of_deposit: "Paid on" })} />
        </section>
      )}

      {Array.isArray(flat.bank_accounts) && flat.bank_accounts.length > 0 && (
        <section className="bks-section">
          <h4>Bank accounts on the return</h4>
          <Rows rows={flat.bank_accounts.map((b, i) => [b.bank || `Account ${i + 1}`, [b.account_number, b.ifsc, b.type].filter(Boolean).join(" · ")])} />
        </section>
      )}

      {notes && <p className="bks-fineprint">{notes}</p>}
    </div>
  );
}
