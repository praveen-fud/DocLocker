// What the reader found in a bank statement, laid out the way a loan
// officer reads it: the money each month, the loans, then the detail.
// Fields: the Document Reader API guide, "Bank statement output".
import { AlertTriangle, CheckCircle, Landmark, Lock, ShieldAlert, XCircle } from "lucide-react";
import "./BankStatementResult.css";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const money = (v, currency = "INR") => {
  const n = num(v);
  if (n === null) return "—";
  const sign = n < 0 ? "−" : "";
  const symbol = currency === "INR" ? "₹" : `${currency} `;
  return `${sign}${symbol}${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
};
const date = (v) => {
  if (!v) return "—";
  const d = new Date(`${v}T00:00:00`);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
const month = (v) => {
  const d = new Date(`${v}-01T00:00:00`);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
};
const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
const dayOf = (v) => (num(v) ? `${ordinal(v)} of the month` : "—");

const RISK = {
  low: { title: "Low risk", Icon: CheckCircle, note: "No serious red flags in this statement." },
  medium: { title: "Medium risk", Icon: AlertTriangle, note: "Something needs a closer look before this goes to a lender." },
  high: { title: "High risk", Icon: XCircle, note: "Serious red flags — check with the student before using this." },
};

// FOIR: the share of income already going to EMIs. Lenders usually want it
// under about 50%.
function foirNote(f) {
  if (f === null) return "No income found";
  if (f <= 0.4) return "Comfortable — room for a new EMI";
  if (f <= 0.55) return "Stretched — some lenders will hesitate";
  return "High — most lenders will decline";
}

// The reader says what it got if it isn't a readable bank statement.
function statementProblem(flat) {
  const t = flat?.document_type;
  if (t === "password_protected") return { kind: "locked", text: "This PDF is locked. Enter its password and read it again." };
  if (t && t !== "bank_statement") return { kind: "wrong", text: "This doesn't look like a bank statement. Check the file and try again." };
  return null;
}

function Table({ head, rows, empty }) {
  if (!rows.length) return <p className="bks-empty">{empty}</p>;
  return (
    <div className="bks-table-wrap">
      <table className="bks-table">
        <thead><tr>{head.map((h) => <th key={h.label} className={h.num ? "is-num" : ""}>{h.label}</th>)}</tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}

export default function BankStatementResult({ result }) {
  const flat = result?.flat || {};
  const full = result?.full || {};
  const cur = flat.account_currency || "INR";
  const m = (v) => money(v, cur);

  const problem = statementProblem(flat);
  if (problem) {
    return (
      <div className={`bks-problem is-${problem.kind}`} role="alert">
        {problem.kind === "locked" ? <Lock size={18} aria-hidden="true" /> : <AlertTriangle size={18} aria-hidden="true" />}
        <p>{problem.text}</p>
      </div>
    );
  }

  const risk = RISK[flat.risk] || null;
  const flags = Array.isArray(flat.flags) ? flat.flags : [];
  const loans = Array.isArray(flat.loans) ? flat.loans : [];
  const income = Array.isArray(flat.income_sources) ? flat.income_sources : [];
  const fixed = Array.isArray(flat.fixed_payments) ? flat.fixed_payments : [];
  const months = Array.isArray(flat.months) ? flat.months : [];
  const expenses = Object.entries(flat.expense_breakdown || {})
    .filter(([, v]) => num(v) !== null && v > 0)
    .sort((a, b) => b[1] - a[1]);
  const expenseTotal = expenses.reduce((n, [, v]) => n + v, 0);
  const foir = num(flat.foir);
  const reconciled = num(full.checks?.balance_reconciled_percent);
  const reasons = full.review?.reasons || {};

  const figures = [
    { label: "Monthly income", value: m(flat.avg_monthly_income), note: income.length ? `${income.length} regular source${income.length === 1 ? "" : "s"}` : "No regular income found", tone: "blue" },
    { label: "EMIs per month", value: m(flat.monthly_emi_obligation), note: `${num(flat.running_loans) ?? 0} running loan${flat.running_loans === 1 ? "" : "s"}`, tone: "blue" },
    { label: "Income after EMIs", value: m(flat.income_after_emi), note: "Income − EMIs", tone: num(flat.income_after_emi) !== null && flat.income_after_emi < 0 ? "red" : "blue" },
    { label: "FOIR", value: foir === null ? "—" : `${Math.round(foir * 100)}%`, note: foirNote(foir), tone: foir === null ? "blue" : foir <= 0.4 ? "green" : foir <= 0.55 ? "gold" : "red" },
    { label: "Spending per month", value: m(flat.avg_monthly_expenses), note: "Bills, cash, transfers out", tone: "blue" },
    { label: "Left each month", value: m(flat.avg_monthly_surplus), note: "Income − EMIs − spending", tone: num(flat.avg_monthly_surplus) !== null && flat.avg_monthly_surplus < 0 ? "red" : "green" },
    { label: "Average balance", value: m(flat.avg_balance), note: `Lowest ${m(flat.min_balance)}`, tone: "blue" },
    { label: "Bounces", value: num(flat.bounces) ?? "—", note: flat.bounces ? "Bounced cheques or EMIs" : "None", tone: flat.bounces ? "red" : "green" },
  ];

  return (
    <div className="bks">
      {/* Whose account, and which months */}
      <div className="bks-account">
        <span className="bks-account-icon" aria-hidden="true"><Landmark size={20} /></span>
        <div className="bks-account-main">
          <strong>{flat.account_holder || "Account holder not read"}</strong>
          <span>{[flat.account_bank, flat.account_account_number, flat.account_ifsc].filter(Boolean).join(" · ") || "Bank details not read"}</span>
        </div>
        <div className="bks-account-period">
          <span>Statement period</span>
          <strong>{date(flat.period_from)} – {date(flat.period_to)}</strong>
        </div>
      </div>

      {/* Risk and red flags */}
      {risk && (
        <div className={`bks-risk is-${flat.risk}`}>
          <risk.Icon size={20} aria-hidden="true" className="bks-risk-icon" />
          <div>
            <strong>{risk.title}</strong>
            <p>{risk.note}</p>
            {flags.length > 0 && (
              <ul className="bks-flags">{flags.map((f) => <li key={f}><ShieldAlert size={13} aria-hidden="true" /> {f}</li>)}</ul>
            )}
            {Object.entries(reasons).length > 0 && (
              <ul className="bks-flags is-review">{Object.entries(reasons).map(([k, v]) => <li key={k}>{Array.isArray(v) ? v.join("; ") : String(v)}</li>)}</ul>
            )}
          </div>
        </div>
      )}

      {/* The money each month */}
      <dl className="bks-figures">
        {figures.map((f) => (
          <div key={f.label} className={`bks-figure is-${f.tone}`}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
            <span>{f.note}</span>
          </div>
        ))}
      </dl>
      <p className="bks-fineprint">Monthly figures are averages over full months only. EMIs per month counts loans still running; FOIR is EMIs ÷ income.</p>

      {reconciled !== null && (
        <p className={`bks-check ${reconciled >= 100 ? "is-ok" : "is-warn"}`}>
          {reconciled >= 100 ? <CheckCircle size={14} aria-hidden="true" /> : <AlertTriangle size={14} aria-hidden="true" />}
          {reconciled >= 100
            ? "Every row adds up to the printed running balance."
            : `${Math.round(reconciled)}% of rows add up to the printed balance — a row may be misread, or the statement edited.`}
        </p>
      )}

      <section className="bks-section">
        <h4>Loans and credit cards</h4>
        <Table
          head={[{ label: "Lender" }, { label: "Type" }, { label: "EMI", num: true }, { label: "Paid on" }, { label: "Months paid", num: true }, { label: "Status" }]}
          empty="No loan or credit card payments found."
          rows={loans.map((l, i) => (
            <tr key={`${l.lender}-${i}`} className={l.counted ? "" : "is-muted"}>
              <td><strong>{l.lender || "—"}</strong></td>
              <td>{l.loan_type || "—"}</td>
              <td className="is-num">{m(l.monthly_emi)}</td>
              <td>{dayOf(l.usual_day)}</td>
              <td className="is-num">{num(l.months_paid) ?? "—"}{Array.isArray(l.missed_months) && l.missed_months.length ? <span className="bks-miss"> · missed {l.missed_months.map(month).join(", ")}</span> : null}</td>
              <td>
                {l.status || "—"}
                <span className={`bks-badge ${l.counted ? "is-in" : ""}`}>{l.counted ? "In EMIs" : "Not in EMIs"}</span>
              </td>
            </tr>
          ))}
        />
        {loans.length > 0 && <p className="bks-fineprint">“Not in EMIs”: one-time part-payments, stopped loans, extra instalments or credit card bills. Where the type reads “type not shown”, ask the student.</p>}
      </section>

      <section className="bks-section">
        <h4>Income</h4>
        <Table
          head={[{ label: "From" }, { label: "Kind" }, { label: "Per month", num: true }, { label: "Months", num: true }, { label: "Paid on" }]}
          empty="No salary or regular credits found."
          rows={income.map((s, i) => (
            <tr key={`${s.from}-${i}`}>
              <td><strong>{s.from || "—"}</strong></td>
              <td>{s.kind || "—"}</td>
              <td className="is-num">{m(s.monthly_amount)}</td>
              <td className="is-num">{num(s.months) ?? "—"}</td>
              <td>{dayOf(s.usual_day)}</td>
            </tr>
          ))}
        />
      </section>

      {fixed.length > 0 && (
        <section className="bks-section">
          <h4>Fixed monthly payments</h4>
          <Table
            head={[{ label: "To" }, { label: "Amount", num: true }, { label: "Months", num: true }, { label: "Paid on" }]}
            empty=""
            rows={fixed.map((f, i) => (
              <tr key={`${f.to}-${i}`}>
                <td><strong>{f.to || "—"}</strong></td>
                <td className="is-num">{m(f.amount)}</td>
                <td className="is-num">{num(f.months) ?? "—"}</td>
                <td>{dayOf(f.usual_day)}</td>
              </tr>
            ))}
          />
          <p className="bks-fineprint">Not counted as EMIs. These may be rent, a chit fund or a private loan — ask the student.</p>
        </section>
      )}

      {expenses.length > 0 && (
        <section className="bks-section">
          <h4>Spending per month, by category</h4>
          <Table
            head={[{ label: "Category" }, { label: "Per month", num: true }, { label: "Share", num: true }]}
            empty=""
            rows={expenses.map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td className="is-num">{m(v)}</td>
                <td className="is-num">{expenseTotal ? `${Math.round((v / expenseTotal) * 100)}%` : "—"}</td>
              </tr>
            ))}
          />
        </section>
      )}

      <section className="bks-section">
        <h4>Month by month</h4>
        <Table
          head={[{ label: "Month" }, { label: "Income", num: true }, { label: "EMIs", num: true }, { label: "Spending", num: true }, { label: "Left", num: true }, { label: "Closing balance", num: true }, { label: "Lowest", num: true }]}
          empty="No full months in this statement."
          rows={months.map((r) => (
            <tr key={r.month}>
              <td><strong>{month(r.month)}</strong></td>
              <td className="is-num">{m(r.income)}</td>
              <td className="is-num">{m(r.emi)}</td>
              <td className="is-num">{m(r.expenses)}</td>
              <td className={`is-num${num(r.left) !== null && r.left < 0 ? " is-neg" : ""}`}>{m(r.left)}</td>
              <td className="is-num">{m(r.closing_balance)}</td>
              <td className="is-num">{m(r.min_balance)}</td>
            </tr>
          ))}
        />
      </section>
    </div>
  );
}
