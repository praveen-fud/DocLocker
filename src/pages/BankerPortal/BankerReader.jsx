import { Lock, ScanSearch, Sparkles } from "lucide-react";
import DocumentReader from "../Admin/DocumentReader";
import "./BankerReader.css";

// The Document Reader inside the lender portal: same tool the team uses, minus
// 10th / 12th, metered as a free trial (later a subscription). Nothing the
// lender uploads is stored; the server only counts successful reads.
export default function BankerReader({ access, onRead }) {
  const trial = access?.plan !== "subscribed";
  const used = access?.used ?? 0;
  const limit = access?.freeLimit ?? 0;
  const left = access?.remaining ?? null;
  const out = trial && left !== null && left <= 0;
  const pct = trial && limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const low = trial && left !== null && left > 0 && left <= Math.max(3, Math.round(limit * 0.2));

  return (
    <div className="bk-reader">
      <header className="bk-head">
        <div className="bk-head-text">
          <h1 className="bk-title">Document Reader</h1>
          <p className="bk-subtitle">Read passports, Aadhaar, PAN, bank statements and ITRs in seconds. Nothing you upload is stored.</p>
        </div>
      </header>

      <section className={`bkr-plan${out ? " is-out" : low ? " is-low" : ""}`} aria-label="Your Document Reader plan">
        <span className="bkr-plan-icon" aria-hidden="true">{trial ? <ScanSearch size={20} /> : <Sparkles size={20} />}</span>
        <div className="bkr-plan-text">
          <span className="bkr-plan-kicker">{trial ? "Free trial" : "Subscribed"}</span>
          <strong className="bkr-plan-line">
            {trial
              ? out ? `You’ve used all ${limit} free reads` : `${left} of ${limit} free reads left`
              : `Unlimited reads · ${used} so far`}
          </strong>
          {trial && (
            <span className="bkr-meter" role="progressbar" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used} aria-label={`${used} of ${limit} free reads used`}>
              <span className="bkr-meter-fill" style={{ width: `${pct}%` }} />
            </span>
          )}
          <span className="bkr-plan-note">
            {trial ? "Each document counts once, however many files it has. Reads that fail are free." : "Thanks for subscribing."}
          </span>
        </div>
      </section>

      {out && (
        <div className="bkr-out" role="status">
          <Lock size={18} aria-hidden="true" />
          <div>
            <strong>Keep reading documents with a subscription</strong>
            <p>Contact your Flyurdream relationship manager to continue using the Document Reader.</p>
          </div>
        </div>
      )}

      <DocumentReader allowedTypes={access?.docTypes} onRead={onRead} disabled={out} />
    </div>
  );
}
