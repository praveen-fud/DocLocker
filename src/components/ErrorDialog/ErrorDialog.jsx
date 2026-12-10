import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleAlert, ShieldAlert, FileText, Lightbulb, X } from "lucide-react";
import { subscribeErrors } from "../../utils/errorDialog";
import "./ErrorDialog.css";

// Shows errors raised with showError() as a pop-up in the middle of the
// screen. One at a time; if more arrive while one is open they wait their
// turn ("1 of 3"). Esc, the close button, or a click outside dismisses it.
export default function ErrorDialogHost() {
  const [queue, setQueue] = useState([]);
  const okRef = useRef(null);
  const lastFocus = useRef(null);

  useEffect(() => subscribeErrors((entry) => {
    setQueue((q) => {
      // The same message twice in a row (a retry loop, a double click) is shown once.
      const last = q[q.length - 1];
      if (last && last.message === entry.message && last.title === entry.title) return q;
      return [...q, entry].slice(-5);
    });
  }), []);

  const current = queue[0];

  useEffect(() => {
    if (!current) return undefined;
    if (!lastFocus.current) lastFocus.current = document.activeElement;
    okRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); setQueue((q) => q.slice(1)); } };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [current]);

  useEffect(() => {
    if (current || !lastFocus.current) return;
    lastFocus.current.focus?.();
    lastFocus.current = null;
  }, [current]);

  if (!current) return null;

  const close = () => setQueue((q) => q.slice(1));
  const retry = () => { const fn = current.onRetry; close(); fn?.(); };
  const Icon = current.tone === "rejected" ? ShieldAlert : CircleAlert;

  return createPortal(
    <div className="errdlg-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div
        key={current.id}
        className={`errdlg is-${current.tone}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="errdlg-title"
        aria-describedby="errdlg-msg"
      >
        <button type="button" className="errdlg-x" onClick={close} aria-label="Close">
          <X size={16} />
        </button>
        <div className="errdlg-head">
          <span className="errdlg-icon" aria-hidden="true"><Icon size={22} /></span>
          <div className="errdlg-heading">
            <h2 id="errdlg-title" className="errdlg-title">{current.title}</h2>
            {queue.length > 1 && <span className="errdlg-count">1 of {queue.length}</span>}
          </div>
        </div>

        {current.file && (
          <p className="errdlg-file" title={current.file}>
            <FileText size={14} aria-hidden="true" /> <span>{current.file}</span>
          </p>
        )}

        <p id="errdlg-msg" className="errdlg-msg">{current.message}</p>

        {current.hint && (
          <div className="errdlg-hint">
            <Lightbulb size={16} aria-hidden="true" />
            <div>
              <strong>What to do</strong>
              <p>{current.hint}</p>
            </div>
          </div>
        )}

        <div className="errdlg-actions">
          {current.onRetry && (
            <button type="button" className="errdlg-btn errdlg-btn--ghost" onClick={retry}>{current.retryLabel}</button>
          )}
          <button type="button" ref={okRef} className="errdlg-btn errdlg-btn--primary" onClick={close}>
            {queue.length > 1 ? "Next" : "OK, got it"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
