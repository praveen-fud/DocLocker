// What the co-applicants' bank statements say about repaying a loan, for
// staff on the student profile. The figures come from our document reader
// (stored on the student under extractions); the verdicts and EMI room from
// utils/bankStatements.js.
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle, FileSearch, Info, Landmark, Lock, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import { FOIR_LIMIT, emiRoom } from "../../utils/bankStatements";
import BankStatementResult from "./BankStatementResult";
import "./BankAnalysis.css";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const money = (v) => {
  const n = num(v);
  if (n === null) return "—";
  return `${n < 0 ? "−" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
};
// ₹1.2L / ₹68.5K for chart labels
const short = (n) => (n >= 1e5 ? `₹${(n / 1e5).toFixed(1).replace(/\.0$/, "")}L` : n >= 1e3 ? `₹${Math.round(n / 1e3)}K` : `₹${Math.round(n)}`);
const day = (v) => {
  const d = new Date(`${v}T00:00:00`);
  return v && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
};
const monthName = (v) => {
  const d = new Date(`${v}-01T00:00:00`);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString("en-IN", { month: "short" });
};

const VERDICT = {
  good: { Icon: CheckCircle, word: "Looks healthy", note: "Clean account with room for a new EMI." },
  fair: { Icon: AlertTriangle, word: "Needs explaining", note: "Fundable, but a lender will ask about the points below." },
  risk: { Icon: XCircle, word: "Red flags", note: "Most lenders will question this account." },
};

// FOIR: how much of the income already goes to EMIs. The line marks the
// usual lender limit.
function FoirMeter({ foir }) {
  const pct = foir === null ? null : Math.round(foir * 100);
  const tone = pct === null ? "none" : pct <= 40 ? "good" : pct <= 55 ? "fair" : "risk";
  return (
    <div className={`bka-foir is-${tone}`}>
      <div className="bka-foir-track" role="img" aria-label={pct === null ? "FOIR not known" : `FOIR ${pct}%, lender limit ${FOIR_LIMIT * 100}%`}>
        <span className="bka-foir-fill" style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
        <span className="bka-foir-limit" style={{ left: `${FOIR_LIMIT * 100}%` }} aria-hidden="true" />
      </div>
      <span className="bka-foir-scale" aria-hidden="true"><span>0%</span><span style={{ left: `${FOIR_LIMIT * 100}%` }}>Limit {FOIR_LIMIT * 100}%</span><span>100%</span></span>
    </div>
  );
}

// Money in and out each month, side by side.
function CashFlow({ months }) {
  const rows = months.filter((m) => num(m.credits) !== null || num(m.debits) !== null);
  if (rows.length < 2) return null;
  const max = Math.max(...rows.flatMap((m) => [m.credits || 0, m.debits || 0]), 1);
  return (
    <figure className="bka-flow">
      <figcaption>
        <span>Money in and out each month</span>
        <span className="bka-legend">
          <span><i className="is-in" aria-hidden="true" /> In</span>
          <span><i className="is-out" aria-hidden="true" /> Out</span>
        </span>
      </figcaption>
      <ol className="bka-flow-bars">
        {rows.map((m) => (
          <li key={m.month} tabIndex={0} aria-label={`${monthName(m.month)}: in ${money(m.credits)}, out ${money(m.debits)}${num(m.emi) ? `, EMIs ${money(m.emi)}` : ""}`}>
            <span className="bka-flow-pair" aria-hidden="true">
              <span className="bka-bar is-in" style={{ height: `${((m.credits || 0) / max) * 100}%` }} />
              <span className="bka-bar is-out" style={{ height: `${((m.debits || 0) / max) * 100}%` }} />
            </span>
            <span className="bka-flow-month" aria-hidden="true">{monthName(m.month)}</span>
            <span className="bka-tip" aria-hidden="true">
              <strong>{monthName(m.month)}</strong>
              <span>In {short(m.credits || 0)}</span>
              <span>Out {short(m.debits || 0)}</span>
              {num(m.emi) ? <span>EMIs {short(m.emi)}</span> : null}
              {num(m.closing_balance) !== null ? <span>Balance {short(m.closing_balance)}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

const FLAG_ICON = { high: XCircle, medium: AlertTriangle, low: Info };

// One statement, summarised: verdict, the four figures lenders ask about,
// the months, and what the reader flagged.
function StatementSummary({ st, onOpen }) {
  const f = st.flat;
  const v = VERDICT[st.rating.status] || VERDICT.fair;
  const room = emiRoom(f);
  const foir = num(f.foir);
  const loans = Array.isArray(f.loans) ? f.loans.filter((l) => l.status !== "closed") : [];
  const sources = Array.isArray(f.income_sources) ? f.income_sources : [];
  const period = [day(f.period_from), day(f.period_to)].filter(Boolean).join(" – ");
  return (
    <article className={`bka-statement is-${st.rating.status}`}>
      <header className="bka-head">
        <span className="bka-bank" aria-hidden="true"><Landmark size={18} /></span>
        <div className="bka-who">
          <strong>{st.owner.label}{st.owner.relation ? <span className="bka-rel">{st.owner.relation}</span> : null}</strong>
          <span>{[f.account_bank, period, num(f.months_covered) ? `${f.months_covered} months` : ""].filter(Boolean).join(" · ") || "Bank statement"}</span>
        </div>
        <span className={`bka-verdict is-${st.rating.status}`}><v.Icon size={15} aria-hidden="true" /> {v.word}</span>
      </header>

      <dl className="bka-kpis">
        <div>
          <dt>Income a month</dt>
          <dd>{money(f.avg_monthly_income)}</dd>
          <small>{sources.length ? `${sources.length} regular source${sources.length === 1 ? "" : "s"}${sources[0]?.from ? ` · ${sources[0].from}` : ""}` : "No regular income found"}</small>
        </div>
        <div>
          <dt>EMIs already paid</dt>
          <dd>{money(f.monthly_emi_obligation ?? f.avg_monthly_emi)}</dd>
          <small>{num(f.running_loans) ? `${f.running_loans} running loan${f.running_loans === 1 ? "" : "s"}` : "No running loans"}</small>
        </div>
        <div className="bka-kpi-foir">
          <dt>EMIs vs income (FOIR)</dt>
          <dd>{foir === null ? "—" : `${Math.round(foir * 100)}%`}</dd>
          <FoirMeter foir={foir} />
        </div>
        <div className="bka-kpi-room">
          <dt>Room for a new EMI</dt>
          <dd>{room === null ? "—" : `${money(room)}`}<span>/month</span></dd>
          <small>Keeping all EMIs under {FOIR_LIMIT * 100}% of income</small>
        </div>
      </dl>

      <div className="bka-mid">
        <CashFlow months={Array.isArray(f.months) ? f.months : []} />
        <dl className="bka-facts">
          <div><dt>Average balance</dt><dd>{money(f.avg_balance)}</dd></div>
          <div><dt>Lowest balance</dt><dd>{money(f.min_balance)}</dd></div>
          <div><dt>Left after spending</dt><dd className={num(f.avg_monthly_surplus) < 0 ? "is-neg" : undefined}>{money(f.avg_monthly_surplus)}</dd></div>
          <div><dt>Bounced payments</dt><dd className={f.bounces ? "is-neg" : "is-pos"}>{num(f.bounces) ?? "—"}</dd></div>
        </dl>
      </div>

      {(st.flags.length > 0 || loans.length > 0) && (
        <div className="bka-notes">
          {st.flags.length > 0 && (
            <ul className="bka-flags" aria-label="What the reader flagged">
              {st.flags.slice(0, 4).map((fl) => {
                const Icon = FLAG_ICON[fl.level] || ShieldAlert;
                return <li key={fl.text} className={`is-${fl.level || "medium"}`}><Icon size={15} aria-hidden="true" /> <span>{fl.text}</span></li>;
              })}
            </ul>
          )}
          {loans.length > 0 && (
            <ul className="bka-loans" aria-label="Loans being repaid">
              {loans.slice(0, 4).map((l, i) => (
                <li key={`${l.lender}-${i}`}>
                  <strong>{l.lender || "Lender not named"}</strong>
                  <span>{[l.loan_type, money(l.monthly_emi) + "/month", num(l.missed_months) ? `${l.missed_months} missed` : ""].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <footer className="bka-foot">
        <span>
          {v.note}
          {st.reconciled !== null && st.reconciled < 100 ? ` Balances add up on ${Math.round(st.reconciled)}% of rows.` : ""}
        </span>
        {onOpen && <button type="button" className="sp-link" onClick={onOpen}>Every transaction detail <ArrowRight size={14} /></button>}
      </footer>
    </article>
  );
}

// Documents already tried this session, so a failed or locked one isn't
// sent to the reader again each time the profile or tab opens.
const triedAutomatically = new Set();

// A bank statement or income tax return uploaded but not read yet
// (students from before these were read). Staff who can analyse get it
// read as soon as it's shown; a locked statement then asks for the password.
export function PendingDocument({ item, canAnalyse, onAnalyse }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  const [password, setPassword] = useState("");
  const run = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onAnalyse(item, locked ? password : "");
    } catch (err) {
      setLocked(Boolean(err.locked) || locked);
      setError(err.locked ? (locked ? "That password didn’t open it. Check it with the student." : "This PDF is password-protected. Enter its password to read it.") : (err.message || "Couldn’t read the document."));
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!canAnalyse || !item.fileId || triedAutomatically.has(item.fileId)) return;
    const t = setTimeout(() => { triedAutomatically.add(item.fileId); run(); }, 0);
    return () => clearTimeout(t);
    // run once per file, when it first appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAnalyse, item.fileId]);
  return (
    <li className="bka-pending">
      <span className="bka-pending-icon" aria-hidden="true"><FileSearch size={17} /></span>
      <div className="bka-pending-text">
        <strong>{item.owner.label}</strong>
        <span>{item.name}{item.fileIds?.length > 1 ? ` + ${item.fileIds.length - 1} more page${item.fileIds.length > 2 ? "s" : ""}` : ""}</span>
        {error && <span className="bka-pending-err" role="alert">{error}</span>}
      </div>
      {canAnalyse && (
        <form className="bka-pending-actions" onSubmit={run}>
          {locked && (
            <label className="bka-pw">
              <Lock size={14} aria-hidden="true" />
              <span className="lc-sr">PDF password</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="PDF password" autoComplete="off" required />
            </label>
          )}
          <button type="submit" className="sp-btn sp-btn--sm sp-btn--primary" disabled={busy}>
            {busy ? <><RefreshCw size={14} className="spin" /> Reading… up to a minute</> : <><FileSearch size={14} /> Analyse</>}
          </button>
        </form>
      )}
    </li>
  );
}

// Overview: every statement, summarised, plus any still to analyse.
export function BankSnapshot({ statements, canAnalyse, onAnalyse, onOpen }) {
  const { read, pending } = statements;
  return (
    <section className="sp-card bka" aria-labelledby="bka-title">
      <h3 className="sp-card-title" id="bka-title">
        <Landmark size={16} /> Bank statement analysis
        {read.length > 0 && <span className="sp-card-count">{read.length} read</span>}
      </h3>
      {read.length === 0 && pending.length === 0 && (
        <p className="bka-empty">No bank statement yet. Lenders check the co-applicant&apos;s last 6 months — once it&apos;s uploaded, the income, EMIs and bounces show here.</p>
      )}
      {read.map((st) => <StatementSummary key={st.key} st={st} onOpen={onOpen} />)}
      {pending.length > 0 && (
        <>
          <p className="bka-pending-head">Uploaded, not analysed yet</p>
          <ul className="bka-pending-list">
            {pending.map((it) => <PendingDocument key={it.key} item={it} canAnalyse={canAnalyse} onAnalyse={onAnalyse} />)}
          </ul>
        </>
      )}
    </section>
  );
}

// The Bank statement tab: the summary, then every detail the reader found.
export function BankAnalysisTab({ statements, canAnalyse, onAnalyse }) {
  const { read, pending } = statements;
  return (
    <div className="bka-tab">
      {pending.length > 0 && (
        <section className="sp-card">
          <h3 className="sp-card-title"><FileSearch size={16} /> Uploaded, not analysed yet</h3>
          <ul className="bka-pending-list">
            {pending.map((it) => <PendingDocument key={it.key} item={it} canAnalyse={canAnalyse} onAnalyse={onAnalyse} />)}
          </ul>
        </section>
      )}
      {read.map((st) => (
        <section key={st.key} className="sp-card bka">
          <StatementSummary st={st} />
          <details className="bka-detail">
            <summary>Monthly breakdown, loans, income sources and spending</summary>
            <BankStatementResult result={{ flat: st.flat }} />
          </details>
        </section>
      ))}
      {read.length === 0 && pending.length === 0 && (
        <section className="sp-card"><p className="bka-empty">No bank statement has been uploaded yet.</p></section>
      )}
    </div>
  );
}
