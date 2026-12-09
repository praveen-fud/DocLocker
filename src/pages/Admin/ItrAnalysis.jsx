// What the income tax returns say on the student profile: each earning
// person's income year by year, whether every return was filed on time and
// verified, and what the reader flagged. Data: utils/itrReturns.js.
import { AlertTriangle, ArrowRight, CheckCircle, FileSearch, FileText, Info, ShieldAlert, XCircle } from "lucide-react";
import { PendingDocument } from "./BankAnalysis";
import ItrResult from "./ItrResult";
import "./BankAnalysis.css";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const money = (v) => (num(v) === null ? "—" : `₹${Math.round(v).toLocaleString("en-IN")}`);
const lakh = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : `₹${(n / 1e5).toFixed(n % 1e5 ? 1 : 0)}L`);

const VERDICT = {
  good: { Icon: CheckCircle, word: "Looks fine" },
  fair: { Icon: AlertTriangle, word: "Needs a look" },
  risk: { Icon: XCircle, word: "Problem" },
};
const FLAG_ICON = { high: XCircle, medium: AlertTriangle, low: Info };

// One person's returns: the latest year's figures, then every year side by
// side so the income trend and filing record read at a glance.
function ItrPerson({ person, onOpen }) {
  const { owner, returns, latest, growth } = person;
  const v = VERDICT[latest.rating.status];
  const max = Math.max(...returns.map((r) => r.income || 0), 1);
  const flags = latest.flags.filter((f) => f.level === "high" || f.level === "medium").slice(0, 3);
  return (
    <article className={`bka-statement is-${latest.rating.status}`}>
      <header className="bka-head">
        <span className="bka-bank" aria-hidden="true"><FileText size={18} /></span>
        <div className="bka-who">
          <strong>{owner.label}{owner.relation ? <span className="bka-rel">{owner.relation}</span> : null}</strong>
          <span>{returns.length} year{returns.length === 1 ? "" : "s"} of returns{latest.flat.source_of_income ? ` · ${latest.flat.source_of_income}` : ""}</span>
        </div>
        <span className={`bka-verdict is-${latest.rating.status}`}><v.Icon size={15} aria-hidden="true" /> {v.word}</span>
      </header>

      <dl className="bka-kpis">
        <div>
          <dt>Income a year</dt>
          <dd>{latest.income ? lakh(latest.income) : "—"}</dd>
          <small>{latest.flat.assessment_year ? `Latest return · AY ${latest.flat.assessment_year}` : "Latest return"}</small>
        </div>
        <div>
          <dt>Income a month</dt>
          <dd>{money(latest.flat.monthly_income ?? (latest.income ? latest.income / 12 : null))}</dd>
          <small>As declared to the tax department</small>
        </div>
        <div>
          <dt>Change on the year before</dt>
          <dd className={growth !== null && growth < 0 ? "bka-neg" : undefined}>{growth === null ? "—" : `${growth >= 0 ? "+" : "−"}${Math.abs(Math.round(growth * 100))}%`}</dd>
          <small>{growth === null ? "Needs two years of returns" : growth < -0.1 ? "Income fell — lenders will ask why" : growth > 0.5 ? "Big jump — lenders may ask for proof" : "Steady"}</small>
        </div>
        <div className="bka-kpi-room">
          <dt>Tax still due</dt>
          <dd>{money(latest.flat.outstanding_tax_due ?? 0)}</dd>
          <small>{num(latest.flat.outstanding_tax_due) ? "Unpaid tax on the latest return" : "Nothing outstanding"}</small>
        </div>
      </dl>

      <ol className="itr-years" aria-label="Income by year">
        {returns.map((r) => {
          const late = /^no\b/i.test(String(r.flat.filed_on_time || ""));
          const verified = String(r.flat.e_verified || "");
          return (
            <li key={r.key}>
              <span className="itr-ay">{r.flat.assessment_year ? `AY ${r.flat.assessment_year}` : "Year not read"}</span>
              <span className="itr-bar-wrap" aria-hidden="true">
                <span className={`itr-bar is-${r.rating.status}`} style={{ width: `${Math.max(2, ((r.income || 0) / max) * 100)}%` }} />
              </span>
              <span className="itr-amount">{r.income ? lakh(r.income) : "—"}</span>
              <span className="itr-chips">
                <span className={`itr-chip ${late ? "is-warn" : /^yes/i.test(String(r.flat.filed_on_time || "")) ? "is-ok" : ""}`}>{late ? "Late" : /^yes/i.test(String(r.flat.filed_on_time || "")) ? "On time" : "Date not read"}</span>
                <span className={`itr-chip ${/^yes/i.test(verified) ? "is-ok" : /^no\b/i.test(verified) ? "is-bad" : "is-warn"}`}>{/^yes/i.test(verified) ? "Verified" : /^no\b/i.test(verified) ? "Not verified" : "Verification not shown"}</span>
                {r.acknowledgementOnly && <span className="itr-chip">ITR-V only</span>}
              </span>
            </li>
          );
        })}
      </ol>

      {(flags.length > 0 || latest.rating.reasons.length > 0) && (
        <div className="bka-notes">
          <ul className="bka-flags" aria-label="Points to check on the latest return">
            {flags.map((fl) => {
              const Icon = FLAG_ICON[fl.level] || ShieldAlert;
              return <li key={fl.text} className={`is-${fl.level || "medium"}`}><Icon size={15} aria-hidden="true" /> <span>{fl.text.replace(/^./, (c) => c.toUpperCase())}</span></li>;
            })}
            {latest.rating.reasons.filter((t) => !flags.some((f) => f.text.toLowerCase() === t.toLowerCase())).slice(0, 3).map((t) => (
              <li key={t} className="is-medium"><AlertTriangle size={15} aria-hidden="true" /> <span>{t}</span></li>
            ))}
          </ul>
        </div>
      )}

      {onOpen && (
        <footer className="bka-foot">
          <span>Income as declared on the returns, not a lender&apos;s assessment.</span>
          <button type="button" className="sp-link" onClick={onOpen}>Every detail on the returns <ArrowRight size={14} /></button>
        </footer>
      )}
    </article>
  );
}

// Overview: every earning person's returns, plus any still to read.
export function ItrSnapshot({ itr, canAnalyse, onAnalyse, onOpen }) {
  const { people, pending } = itr;
  const years = people.reduce((n, p) => n + p.returns.length, 0);
  return (
    <section className="sp-card bka" aria-labelledby="itr-title">
      <h3 className="sp-card-title" id="itr-title">
        <FileText size={16} /> Income tax returns
        {years > 0 && <span className="sp-card-count">{years} read</span>}
      </h3>
      {people.length === 0 && pending.length === 0 && (
        <p className="bka-empty">No income tax return yet. Lenders want the earning co-applicant&apos;s last 2 years of ITR (or Form 16) — once uploaded, the income for each year and the filing record show here.</p>
      )}
      {people.map((p) => <ItrPerson key={p.owner.index ?? "student"} person={p} onOpen={onOpen} />)}
      {pending.length > 0 && (
        <>
          <p className="bka-pending-head">Uploaded, not read yet</p>
          <ul className="bka-pending-list">
            {pending.map((it) => <PendingDocument key={it.key} item={it} canAnalyse={canAnalyse} onAnalyse={onAnalyse} />)}
          </ul>
        </>
      )}
    </section>
  );
}

// The Finances tab: the summary, then each year's return in full.
export function ItrTab({ itr, canAnalyse, onAnalyse }) {
  const { people, pending } = itr;
  return (
    <div className="bka-tab">
      {pending.length > 0 && (
        <section className="sp-card">
          <h3 className="sp-card-title"><FileSearch size={16} /> Income tax returns not read yet</h3>
          <ul className="bka-pending-list">
            {pending.map((it) => <PendingDocument key={it.key} item={it} canAnalyse={canAnalyse} onAnalyse={onAnalyse} />)}
          </ul>
        </section>
      )}
      {people.map((p) => (
        <section key={p.owner.index ?? "student"} className="sp-card bka">
          <ItrPerson person={p} />
          {p.returns.map((r) => (
            <details key={r.key} className="bka-detail">
              <summary>{r.flat.assessment_year ? `AY ${r.flat.assessment_year}` : "Return"} — {r.flat.itr_form || "income tax return"}</summary>
              <ItrResult flat={r.flat} flags={r.flags} review={r.review} form16={r.form16} />
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
