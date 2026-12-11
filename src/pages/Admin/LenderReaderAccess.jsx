// Superadmin only: switch a lender's Document Reader on or off, choose free
// trial or subscribed, set the free reads, and see what they've read.
import { useEffect, useState } from "react";
import { RefreshCw, ScanSearch } from "lucide-react";
import { getLenderReaderAccess, setLenderReaderAccess } from "../../utils/driveApi";

const TYPE_LABEL = { passport: "Passport", aadhaar: "Aadhaar", pan: "PAN", bank_statement: "Bank statement", itr: "ITR" };
const when = (ts) => (ts ? new Date(ts).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");

export default function LenderReaderAccess({ bankerId }) {
  const [access, setAccess] = useState(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState("");

  useEffect(() => {
    let cancelled = false;
    getLenderReaderAccess(bankerId)
      .then((a) => { if (!cancelled) { setAccess(a); setLimit(String(a.freeLimit)); } })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [bankerId]);

  const save = async (change, done) => {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const a = await setLenderReaderAccess(bankerId, change);
      setAccess(a);
      setLimit(String(a.freeLimit));
      setMsg(done);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const limitNum = Number(limit);
  const limitValid = limit !== "" && Number.isInteger(limitNum) && limitNum >= 0 && limitNum <= 100000;
  const trial = access?.plan !== "subscribed";

  return (
    <section className="lpf-card lpf-reader" aria-labelledby="lpf-reader-title">
      <header className="lpf-section-head">
        <h3 id="lpf-reader-title"><ScanSearch size={16} aria-hidden="true" />Document Reader</h3>
        {access && (
          <label className="lpf-switch">
            <input type="checkbox" checked={access.enabled} disabled={busy}
              onChange={(e) => save({ enabled: e.target.checked }, e.target.checked ? "Document Reader switched on." : "Document Reader switched off.")} />
            <span className="lpf-switch-track" aria-hidden="true"><span /></span>
            <span className="lpf-switch-label">{access.enabled ? "On" : "Off"}</span>
          </label>
        )}
      </header>

      {!access && !error && <p className="lpf-muted"><RefreshCw size={14} className="spin" /> Loading…</p>}
      {error && <p className="bl-msg bl-msg--err" role="alert">{error}</p>}

      {access && (
        <>
          <p className="lpf-reader-intro">
            Lets this lender read passports, Aadhaar, PAN, bank statements and ITRs. Nothing they upload is stored; each successful read is counted.
          </p>

          <dl className="lpf-tiles lpf-reader-tiles">
            <div><dt>Plan</dt><dd>{trial ? "Free trial" : "Subscribed"}</dd></div>
            <div><dt>Reads used</dt><dd>{access.used}</dd></div>
            <div className={trial && access.remaining === 0 ? "is-bad" : undefined}><dt>Left</dt><dd>{trial ? access.remaining : "No limit"}</dd></div>
            <div><dt>Last read</dt><dd className="lpf-reader-small">{when(access.lastUsed)}</dd></div>
          </dl>

          <div className="lpf-reader-controls">
            <div className="lpf-seg" role="radiogroup" aria-label="Plan">
              {[["trial", "Free trial"], ["subscribed", "Subscribed"]].map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={access.plan === id} disabled={busy || access.plan === id}
                  className={access.plan === id ? "is-on" : ""}
                  onClick={() => save({ plan: id }, id === "subscribed" ? "Marked as subscribed: no read limit." : "Back on the free trial.")}>
                  {label}
                </button>
              ))}
            </div>
            {trial && (
              <form className="lpf-reader-limit" onSubmit={(e) => { e.preventDefault(); if (limitValid) save({ freeLimit: limitNum }, `Free reads set to ${limitNum}.`); }}>
                <label htmlFor="lpf-reader-limit">Free reads</label>
                <input id="lpf-reader-limit" type="number" min={0} max={100000} step={1} value={limit} onChange={(e) => setLimit(e.target.value)} />
                <button type="submit" className="lpf-btn" disabled={busy || !limitValid || limitNum === access.freeLimit}>Save</button>
              </form>
            )}
          </div>

          {msg && <p className="bl-msg bl-msg--ok" role="status">{msg}</p>}

          {access.used > 0 && (
            <div className="lpf-reader-usage">
              <ul className="lpf-chips" aria-label="Reads by document type">
                {Object.entries(access.byType || {}).map(([t, n]) => <li key={t} className="lpf-chip">{TYPE_LABEL[t] || t} · {n}</li>)}
              </ul>
              <ul className="lpf-reader-recent" aria-label="Recent reads">
                {(access.recent || []).map((r, i) => (
                  <li key={i}><span>{TYPE_LABEL[r.docType] || r.docType}</span><span>{r.fileCount} file{r.fileCount === 1 ? "" : "s"}{r.seconds != null ? ` · ${Math.round(r.seconds)}s` : ""}</span><time>{when(r.at)}</time></li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
