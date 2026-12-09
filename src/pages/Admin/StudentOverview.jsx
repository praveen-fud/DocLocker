// The top of a student's Overview: will they get a loan (at a glance), and
// the lenders they tried before. Rules: utils/loanChance.js.
import { AlertTriangle, CheckCircle, CircleHelp, History, Landmark, XCircle } from "lucide-react";
import { getBankLogo } from "../../utils/bankOptions";
import { priorBanksOf, reasonHint, reasonLabel } from "../../utils/previousLenders";
import "./StudentOverview.css";

const STATUS = {
  good: { Icon: CheckCircle, word: "Good" },
  fair: { Icon: AlertTriangle, word: "Fair" },
  risk: { Icon: XCircle, word: "Risk" },
  unknown: { Icon: CircleHelp, word: "Missing" },
};

// The checks, grouped by what staff should do about them
const GROUPS = [
  { status: "risk", title: "Working against the loan" },
  { status: "unknown", title: "Missing — ask the student" },
  { status: "fair", title: "Acceptable, could be better" },
  { status: "good", title: "In good shape" },
];

// Readiness 0–100 as a half dial
function Dial({ pct }) {
  const r = 52;
  const len = Math.PI * r;
  return (
    <svg className="lc-dial" viewBox="0 0 128 74" aria-hidden="true">
      <path d="M12 66 A52 52 0 0 1 116 66" className="lc-dial-track" />
      <path d="M12 66 A52 52 0 0 1 116 66" className="lc-dial-fill" strokeDasharray={`${(len * Math.min(100, pct)) / 100} ${len}`} />
    </svg>
  );
}

export function LoanChanceCard({ chance, onOpenBank }) {
  const { level, title, text, factors, next, good, pct } = chance;
  const count = (st) => factors.filter((f) => f.status === st).length;
  return (
    <section className={`lc lc--${level}`} aria-labelledby="lc-title">
      <div className="lc-hero">
        <div className="lc-score" role="img" aria-label={`Readiness ${pct} out of 100`}>
          <Dial pct={pct} />
          <span className="lc-score-num">{pct}<small>/100</small></span>
          <span className="lc-score-label">Readiness</span>
        </div>
        <div className="lc-verdict">
          <span className="lc-eyebrow"><Landmark size={14} aria-hidden="true" /> Loan chance</span>
          <h3 className="lc-title" id="lc-title">{title}</h3>
          <p className="lc-text">{text}</p>
          <ul className="lc-tally" aria-label={`${good} of ${factors.length} checks good`}>
            {["good", "fair", "risk", "unknown"].map((st) => count(st) > 0 && (
              <li key={st} className={`is-${st}`}><span aria-hidden="true" />{count(st)} {STATUS[st].word.toLowerCase()}</li>
            ))}
          </ul>
        </div>
        {next.length > 0 && (
          <div className="lc-next">
            <strong>What would help most</strong>
            <ol>{next.map((t) => <li key={t}>{t}</li>)}</ol>
          </div>
        )}
      </div>

      <div className="lc-groups">
        {GROUPS.map((g) => {
          const list = factors.filter((f) => f.status === g.status);
          if (!list.length) return null;
          const { Icon } = STATUS[g.status];
          return (
            <div key={g.status} className={`lc-group is-${g.status}`}>
              <h4 className="lc-group-title"><Icon size={15} aria-hidden="true" /> {g.title}</h4>
              <ul className="lc-factors">
                {list.map((f) => (
                  <li key={f.key} className="lc-factor">
                    <span className="lc-label">{f.label}<span className="lc-sr"> — {STATUS[f.status].word}</span></span>
                    <strong className="lc-value">{f.value}</strong>
                    <span className="lc-detail">{f.detail}</span>
                    {(f.key === "banking" || f.key === "itr") && onOpenBank && f.status !== "unknown" && (
                      <button type="button" className="sp-link lc-factor-link" onClick={onOpenBank}>{f.key === "itr" ? "See the returns" : "See the bank analysis"}</button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="lc-foot">An indicator from the student’s answers and documents, not a lender’s decision. Readiness weighs credit, income and the bank statement double.</p>
    </section>
  );
}

export function PriorLendersCard({ personalInfo = {} }) {
  const answer = personalInfo.priorBankApplied;
  const lenders = priorBanksOf(personalInfo);
  const summary = answer === "Yes"
    ? (lenders.length ? `Yes · ${lenders.length} lender${lenders.length === 1 ? "" : "s"}` : "Yes")
    : answer === "No" ? "No · first application" : "Not answered";
  const tone = answer === "Yes" ? "yes" : answer === "No" ? "no" : "none";
  return (
    <section className="sp-card slp" aria-labelledby="slp-title">
      <h3 className="sp-card-title" id="slp-title"><History size={16} /> Lenders tried before</h3>
      <div className="slp-qa">
        <span className="slp-q">Applied to any bank before?</span>
        <span className={`slp-a is-${tone}`}>{summary}</span>
      </div>
      {answer === "Yes" && lenders.length > 0 && (
        <ul className="slp-list">
          {lenders.map((l) => (
            <li key={l.bank} className="slp-row">
              <img src={getBankLogo(l.bank)} alt="" className="slp-logo" />
              <div className="slp-body">
                <div className="slp-line">
                  <strong className="slp-bank">{l.bank}</strong>
                  {l.reason
                    ? <span className="slp-reason" title={reasonHint(l.reason)}>{reasonLabel(l.reason)}</span>
                    : <span className="slp-reason is-missing">Reason not given</span>}
                </div>
                {/* "Other": the student's note says why; the hint is the student's prompt */}
                {l.reason && l.reason !== "other" && <p className="slp-hint">{reasonHint(l.reason)}</p>}
                {l.note && <p className="slp-note">“{l.note}”</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {answer === "Yes" && lenders.length > 0 && (
        <p className="slp-tip">Don’t share this file with these lenders again until the reason is fixed.</p>
      )}
      {!answer && <p className="slp-empty">The student hasn’t answered this yet. It’s on the Background page of their application.</p>}
    </section>
  );
}
