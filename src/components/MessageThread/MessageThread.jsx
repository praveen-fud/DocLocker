import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Send, RefreshCw, Eye, HelpCircle, FileQuestion, Flag, Gavel, MessageSquare, CheckCheck } from "lucide-react";
import { showError } from "../../utils/errorDialog";
import "./MessageThread.css";

// One conversation on an application: the record of messages (oldest at the
// top), and a composer with the message type. Used by staff (profile), the
// lender (banker portal) and the student (portal) with their own loaders.
//
// load()                → { messages, seenBy }
// send({ kind, body })  → the saved message
// markRead()            → called when the thread is open and visible
// kinds                 → [{ value, label }]; a picker shows when there are several

const KIND_META = {
  message: { label: "Message", icon: MessageSquare },
  query: { label: "Query", icon: HelpCircle },
  document_request: { label: "Document request", icon: FileQuestion },
  status: { label: "Status update", icon: Flag },
  decision: { label: "Decision", icon: Gavel },
};
const ROLE_NAMES = { superadmin: "Admin", admin: "Admin", advisor: "Advisor", banker: "Lender", student: "Student" };
const MAX = 4000;
const POLL_MS = 20000;

const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
const dayLabel = (d) => {
  const date = new Date(d);
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === y.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: date.getFullYear() === today.getFullYear() ? undefined : "numeric" });
};
const timeLabel = (d) => new Date(d).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export default function MessageThread({ load, send, markRead, kinds = [{ value: "message", label: "Message" }], title, audience, emptyText, placeholder = "Write a message…" }) {
  const [state, setState] = useState({ loading: true, messages: [], seenBy: [], error: "" });
  const [kind, setKind] = useState(kinds[0]?.value || "message");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);
  const atBottom = useRef(true);
  const lastCount = useRef(0);
  const inputId = useId();

  const refresh = useCallback(async ({ quiet = false } = {}) => {
    try {
      const d = await load();
      setState({ loading: false, messages: d.messages || [], seenBy: d.seenBy || [], error: "" });
      if (document.visibilityState === "visible") markRead?.();
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: quiet && s.messages.length ? s.error : (e.message || "Couldn’t load the messages.") }));
    }
  }, [load, markRead]);

  // Load now, then check for new messages while the page is open
  useEffect(() => {
    const first = setTimeout(() => refresh(), 0);
    const t = setInterval(() => { if (document.visibilityState === "visible") refresh({ quiet: true }); }, POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") refresh({ quiet: true }); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearTimeout(first); clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh]);

  // Keep the newest message in view, unless the reader scrolled up
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (state.messages.length !== lastCount.current && atBottom.current) el.scrollTop = el.scrollHeight;
    lastCount.current = state.messages.length;
  }, [state.messages]);

  const onScroll = () => {
    const el = listRef.current;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  };

  const submit = async (e) => {
    e?.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const message = await send({ kind, body: text });
      atBottom.current = true;
      setState((s) => ({ ...s, messages: [...s.messages, message] }));
      setBody("");
      setKind(kinds[0]?.value || "message");
    } catch (err) {
      showError(err, { title: "Message not sent", hint: "Your text is still in the box. Check your connection and press Send again." });
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit(e);
  };

  // "Seen" under my latest message: who has read the thread since it was sent
  const mineLast = [...state.messages].reverse().find((m) => m.mine);
  const seen = mineLast ? state.seenBy.filter((r) => new Date(r.at) >= new Date(mineLast.createdAt)) : [];

  let lastDay = "";
  return (
    <section className="mt" aria-label={title}>
      {(title || audience) && (
        <header className="mt-head">
          {title && <h3 className="mt-title">{title}</h3>}
          {audience && <p className="mt-audience"><Eye size={14} aria-hidden="true" /> {audience}</p>}
        </header>
      )}

      <div className="mt-list" ref={listRef} onScroll={onScroll} role="log" aria-live="polite" aria-relevant="additions">
        {state.loading && <p className="mt-empty"><RefreshCw size={16} className="mt-spin" aria-hidden="true" /> Loading messages…</p>}
        {!state.loading && state.error && !state.messages.length && (
          <div className="mt-empty mt-empty--error">
            <span>{state.error}</span>
            <button type="button" className="mt-retry" onClick={() => { setState((s) => ({ ...s, loading: true })); refresh(); }}>Try again</button>
          </div>
        )}
        {!state.loading && !state.error && !state.messages.length && (
          <p className="mt-empty">{emptyText || "No messages yet. Anything written here is kept with the application."}</p>
        )}
        {state.messages.map((m) => {
          const day = dayLabel(m.createdAt);
          const showDay = day !== lastDay;
          lastDay = day;
          const k = KIND_META[m.kind] || KIND_META.message;
          const KindIcon = k.icon;
          return (
            <div key={m.id} className="mt-item">
              {showDay && <p className="mt-day"><span>{day}</span></p>}
              <article className={`mt-msg${m.mine ? " is-mine" : ""} kind-${m.kind}`}>
                {!m.mine && <span className="mt-avatar" aria-hidden="true">{initials(m.author)}</span>}
                <div className="mt-bubble">
                  <p className="mt-meta">
                    <strong>{m.mine ? "You" : m.author}</strong>
                    {!m.mine && ROLE_NAMES[m.authorRole] && <span className="mt-role">{ROLE_NAMES[m.authorRole]}</span>}
                    <time dateTime={m.createdAt}>{timeLabel(m.createdAt)}</time>
                  </p>
                  {m.kind !== "message" && <span className="mt-kind"><KindIcon size={13} aria-hidden="true" /> {k.label}</span>}
                  <p className="mt-body">{m.body}</p>
                </div>
              </article>
              {mineLast && m.id === mineLast.id && seen.length > 0 && (
                <p className="mt-seen"><CheckCheck size={14} aria-hidden="true" /> Seen by {seen.map((r) => r.name).join(", ")}</p>
              )}
            </div>
          );
        })}
      </div>

      <form className="mt-compose" onSubmit={submit}>
        {kinds.length > 1 && (
          <div className="mt-kinds" role="radiogroup" aria-label="Message type">
            {kinds.map((k) => {
              const Icon = (KIND_META[k.value] || KIND_META.message).icon;
              return (
                <button
                  key={k.value}
                  type="button"
                  role="radio"
                  aria-checked={kind === k.value}
                  className={`mt-kindbtn${kind === k.value ? " is-on" : ""}`}
                  onClick={() => setKind(k.value)}
                >
                  <Icon size={14} aria-hidden="true" /> {k.label}
                </button>
              );
            })}
          </div>
        )}
        <div className="mt-inputrow">
          <label htmlFor={inputId} className="mt-sr">Your message</label>
          <textarea
            id={inputId}
            className="mt-input"
            rows={2}
            maxLength={MAX}
            placeholder={placeholder}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type="submit" className="mt-send" disabled={!body.trim() || sending} aria-label="Send message">
            {sending ? <RefreshCw size={17} className="mt-spin" aria-hidden="true" /> : <Send size={17} aria-hidden="true" />}
            <span>Send</span>
          </button>
        </div>
        <p className="mt-foot">
          <span>Messages are kept with the application and can’t be edited or deleted. Ctrl + Enter sends.</span>
          {body.length > MAX - 400 && <span className="mt-count">{MAX - body.length} left</span>}
        </p>
      </form>
    </section>
  );
}
