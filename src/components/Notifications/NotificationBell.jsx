import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bell, BellOff, CheckCheck, MessageSquare, HelpCircle, FileText, FilePlus2, FileX2, FileCheck2,
  UserPlus, Send, Landmark, ShieldAlert, Activity, ChevronRight, Loader2, X, RefreshCw,
} from "lucide-react";
import { showError } from "../../utils/errorDialog";
import "./NotificationBell.css";

// The bell with the unread count, and the panel it opens: everything that
// happened that concerns this person, newest first. Choosing one marks it
// read and goes to the page where it happened (onOpen gets its link).
//   api:    { list({before, unreadOnly}), unread(), markRead({ids}|{all}) }
//   onOpen: (link, item) => void, called for items that have a link
//   tone:   "light" (on a light bar) | "dark" (on a dark or coloured bar)
const POLL_MS = 60000;

const TYPE_ICONS = {
  message: MessageSquare,
  student_registered: UserPlus,
  application_submitted: Send,
  document_uploaded: FilePlus2,
  document_added: FilePlus2,
  document_replaced: FileText,
  document_removed: FileX2,
  loan_status: Activity,
  sanction_letter: FileCheck2,
  lender_access_request: HelpCircle,
  lender_access_approved: Landmark,
  lender_access_declined: Landmark,
  lender_access_granted: Landmark,
  lender_access_removed: Landmark,
  lender_document_rejected: ShieldAlert,
  lender_document_uploaded: ShieldAlert,
};
// Colour follows what kind of thing it is, not how urgent: one hue per family
const TYPE_TONE = {
  message: "blue",
  student_registered: "violet", application_submitted: "violet",
  document_uploaded: "teal", document_added: "teal", document_replaced: "teal", document_removed: "rose",
  loan_status: "amber", sanction_letter: "green",
  lender_access_request: "indigo", lender_access_approved: "indigo", lender_access_declined: "rose",
  lender_access_granted: "indigo", lender_access_removed: "slate",
  lender_document_rejected: "rose", lender_document_uploaded: "indigo",
};

function timeAgo(iso, now) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "Just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(d.getFullYear() !== new Date(now).getFullYear() && { year: "numeric" }) });
}

function dayLabel(iso, now) {
  const d = new Date(iso);
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const that = new Date(d); that.setHours(0, 0, 0, 0);
  const diff = Math.round((today - that) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

const PANEL_W = 400;

export default function NotificationBell({ api, onOpen, tone = "light", className = "" }) {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all"); // all | unread
  const [items, setItems] = useState([]);
  const [more, setMore] = useState(false);
  const [state, setState] = useState("idle"); // idle | loading | error | more
  const [pos, setPos] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const btnRef = useRef(null);
  const panelRef = useRef(null);
  const apiRef = useRef(api);
  useEffect(() => { apiRef.current = api; }, [api]);

  // The unread count: on load, every minute, and when the tab comes back.
  const refreshCount = useCallback(() => {
    if (document.visibilityState === "hidden") return;
    apiRef.current.unread().then(setUnread).catch(() => {});
  }, []);
  useEffect(() => {
    refreshCount();
    const t = setInterval(refreshCount, POLL_MS);
    document.addEventListener("visibilitychange", refreshCount);
    window.addEventListener("focus", refreshCount);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", refreshCount);
      window.removeEventListener("focus", refreshCount);
    };
  }, [refreshCount]);

  const load = useCallback(async (which, before) => {
    setState(before ? "more" : "loading");
    try {
      const d = await apiRef.current.list({ before, unreadOnly: which === "unread" });
      setItems((prev) => (before ? [...prev, ...d.items] : d.items));
      setMore(Boolean(d.more));
      setUnread(d.unread || 0);
      setNow(Date.now());
      setState("idle");
    } catch {
      setState(before ? "idle" : "error");
    }
  }, []);

  // Where the panel sits: under the bell, kept on screen. On a phone it's a
  // sheet across the full width (CSS), so no position is needed.
  const place = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(PANEL_W, window.innerWidth - 16);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    setPos({ top: r.bottom + 10, left, width: w });
  }, []);
  useLayoutEffect(() => {
    if (!open) return undefined;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, place]);

  const toggle = () => {
    if (open) { setOpen(false); return; }
    setOpen(true);
    void load(filter);
  };
  const close = useCallback(({ focusBell = true } = {}) => {
    setOpen(false);
    if (focusBell) btnRef.current?.focus();
  }, []);

  // Escape and a click outside close it.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") close(); };
    const onDown = (e) => {
      if (panelRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
      close({ focusBell: false });
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    requestAnimationFrame(() => panelRef.current?.querySelector(".nb-tab.is-active")?.focus());
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [open, close]);

  const switchFilter = (which) => {
    if (which === filter) return;
    setFilter(which);
    void load(which);
  };

  const markAll = async () => {
    const before = items;
    setItems((prev) => (filter === "unread" ? [] : prev.map((i) => ({ ...i, read: true }))));
    setUnread(0);
    try { setUnread(await api.markRead({ all: true })); } catch (err) {
      setItems(before);
      refreshCount();
      showError(err, { title: "Notifications not updated" });
    }
  };

  const choose = useCallback((item) => {
    if (!item.read) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, read: true } : i)));
      setUnread((n) => Math.max(0, n - 1));
      api.markRead({ ids: [item.id] }).then(setUnread).catch(() => refreshCount());
    }
    if (item.link) {
      close({ focusBell: false });
      onOpen?.(item.link, item);
    }
  }, [api, close, onOpen, refreshCount]);
  // One handler for every row (the row says which item it is)
  const onItemClick = (e) => {
    const item = items.find((i) => i.id === e.currentTarget.dataset.id);
    if (item) choose(item);
  };

  const groups = [];
  for (const item of items) {
    const label = dayLabel(item.at, now);
    if (!groups.length || groups[groups.length - 1].label !== label) groups.push({ label, items: [] });
    groups[groups.length - 1].items.push(item);
  }
  const badge = unread > 99 ? "99+" : String(unread);

  const panel = open && (
    <div
      ref={panelRef}
      className="nb-panel"
      role="dialog"
      aria-modal="false"
      aria-label="Notifications"
      style={pos ? { top: pos.top, left: pos.left, width: pos.width } : undefined}
    >
      <div className="nb-head">
        <h2 className="nb-title">Notifications</h2>
        <button type="button" className="nb-markall" onClick={markAll} disabled={unread === 0}>
          <CheckCheck size={15} aria-hidden="true" /> Mark all as read
        </button>
        <button type="button" className="nb-close" onClick={() => close()} aria-label="Close notifications"><X size={17} /></button>
      </div>
      <div className="nb-tabs" role="tablist" aria-label="Show">
        {[["all", "All"], ["unread", unread ? `Unread (${badge})` : "Unread"]].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={filter === id} className={`nb-tab${filter === id ? " is-active" : ""}`} onClick={() => switchFilter(id)}>
            {label}
          </button>
        ))}
      </div>

      <div className="nb-list" aria-busy={state === "loading"}>
        {state === "loading" && (
          <ul className="nb-skeleton" aria-label="Loading notifications">
            {[0, 1, 2, 3].map((i) => <li key={i}><span /><span><i /><i /></span></li>)}
          </ul>
        )}
        {state === "error" && (
          <div className="nb-empty">
            <p>Your notifications didn’t load. Check your connection, then try again.</p>
            <button type="button" className="nb-retry" onClick={() => load(filter)}><RefreshCw size={14} aria-hidden="true" /> Try again</button>
          </div>
        )}
        {(state === "idle" || state === "more") && !items.length && (
          <div className="nb-empty">
            <span className="nb-empty-icon" aria-hidden="true">{filter === "unread" ? <CheckCheck size={22} /> : <BellOff size={22} />}</span>
            <p>{filter === "unread" ? "You’re all caught up." : "Nothing yet. New messages, documents and status changes will show up here."}</p>
          </div>
        )}
        {(state === "idle" || state === "more") && groups.map((g) => (
          <section key={g.label} className="nb-group" aria-label={g.label}>
            <h3 className="nb-day">{g.label}</h3>
            <ul>
              {g.items.map((item) => {
                const Icon = TYPE_ICONS[item.type] || Bell;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`nb-item tone-${TYPE_TONE[item.type] || "slate"}${item.read ? "" : " is-unread"}${item.link ? "" : " is-static"}`}
                      data-id={item.id}
                      onClick={onItemClick}
                    >
                      <span className="nb-icon" aria-hidden="true"><Icon size={17} /></span>
                      <span className="nb-text">
                        <span className="nb-item-title">
                          {item.title}
                          {!item.read && <span className="nb-dot"><span className="sr-only">Unread</span></span>}
                        </span>
                        {item.body && <span className="nb-item-body">{item.body}</span>}
                        <span className="nb-item-meta">
                          <time dateTime={item.at}>{timeAgo(item.at, now)}</time>
                          {item.actor?.name && <> <span aria-hidden="true">·</span> {item.actor.name}{item.actor.role ? ` (${item.actor.role})` : ""}</>}
                        </span>
                      </span>
                      {item.link && <ChevronRight size={16} className="nb-go" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {more && state !== "loading" && state !== "error" && (
          <button type="button" className="nb-more" onClick={() => load(filter, items[items.length - 1]?.id)} disabled={state === "more"}>
            {state === "more" ? <><Loader2 size={14} className="nb-spin" aria-hidden="true" /> Loading…</> : "Show older"}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`nb-bell tone-${tone}${open ? " is-open" : ""}${unread ? " has-unread" : ""} ${className}`}
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        title="Notifications"
      >
        <Bell size={19} aria-hidden="true" />
        {unread > 0 && <span className="nb-badge" aria-hidden="true">{badge}</span>}
      </button>
      {panel && createPortal(<>
        <div className="nb-scrim" aria-hidden="true" />
        {panel}
      </>, document.body)}
    </>
  );
}
