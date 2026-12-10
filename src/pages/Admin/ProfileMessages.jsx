import { useCallback, useEffect, useState } from "react";
import { GraduationCap, Landmark, Lock, RefreshCw } from "lucide-react";
import MessageThread from "../../components/MessageThread/MessageThread";
import { fetchThreads, fetchThread, postThreadMessage, markThreadRead, KIND_LABELS, STAFF_KINDS, LENDER_KINDS } from "../../utils/messagesApi";
import "./ProfileMessages.css";

// The Messages tab of a student's profile (staff), and the lender's view
// (one thread). Threads on the left, the open conversation on the right.
const THREAD_INFO = {
  student: { icon: GraduationCap, label: () => "Student", audience: "The student and your team can read this" },
  lender: { icon: Landmark, label: (t) => t.lender, audience: (t) => `Your team and ${t.lender} can read this. The student can’t.` },
  internal: { icon: Lock, label: () => "Internal notes", audience: "Only your team can read this. Never the student or lenders." },
};
const keyOf = (t) => `${t.channel}|${t.lender || ""}`;
const kindsFor = (list) => list.map((value) => ({ value, label: KIND_LABELS[value] }));

// initialThread: open this conversation first ({ channel, lender }), e.g.
// when arriving from a notification.
export default function ProfileMessages({ studentKey, studentName, asLender = false, onUnreadChange, initialThread = null }) {
  const wanted = initialThread ? keyOf({ channel: initialThread.channel, lender: asLender ? "" : initialThread.lender }) : null;
  const [threads, setThreads] = useState(null);
  const [error, setError] = useState("");
  const [active, setActive] = useState(null);

  const loadThreads = useCallback(async () => {
    try {
      const list = await fetchThreads(studentKey);
      setThreads(list);
      setError("");
      onUnreadChange?.(list.reduce((n, t) => n + t.unread, 0));
      setActive((cur) => {
        if (cur) return cur;
        if (wanted) {
          const hit = list.find((t) => keyOf(t) === wanted || (asLender && t.channel === initialThread?.channel));
          if (hit) return keyOf(hit);
        }
        return list[0] ? keyOf(list[0]) : null;
      });
    } catch (e) {
      setError(e.message);
      setThreads((cur) => cur || []);
    }
  }, [studentKey, onUnreadChange, wanted, asLender]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(loadThreads, 0);
    return () => clearTimeout(t);
  }, [loadThreads]);

  const thread = threads?.find((t) => keyOf(t) === active);
  const threadRef = thread ? { channel: thread.channel, lender: thread.lender || "" } : null;
  const tKey = thread ? keyOf(thread) : "";

  const load = useCallback(() => fetchThread(studentKey, threadRef), [studentKey, tKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = useCallback((msg) => postThreadMessage(studentKey, threadRef, msg), [studentKey, tKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const markRead = useCallback(() => {
    markThreadRead(studentKey, threadRef);
    setThreads((list) => {
      if (!list) return list;
      const next = list.map((t) => (keyOf(t) === tKey ? { ...t, unread: 0 } : t));
      onUnreadChange?.(next.reduce((n, t) => n + t.unread, 0));
      return next;
    });
  }, [studentKey, tKey, onUnreadChange]); // eslint-disable-line react-hooks/exhaustive-deps

  if (threads === null) {
    return <div className="pm pm--loading"><RefreshCw size={16} className="mt-spin" aria-hidden="true" /> Loading conversations…</div>;
  }
  if (!threads.length) {
    return <div className="pm pm--empty">{error || "There’s no conversation you can open on this application."}</div>;
  }

  const info = THREAD_INFO[thread?.channel] || THREAD_INFO.student;
  const audience = typeof info.audience === "function" ? info.audience(thread) : info.audience;
  const kinds = asLender ? kindsFor(LENDER_KINDS) : thread?.channel === "internal" ? [{ value: "message", label: "Note" }] : kindsFor(STAFF_KINDS);
  const single = threads.length === 1;

  return (
    <div className={`pm${single ? " pm--single" : ""}`}>
      {!single && (
        <nav className="pm-threads" aria-label="Conversations">
          {threads.map((t) => {
            const ti = THREAD_INFO[t.channel];
            const Icon = ti.icon;
            const on = keyOf(t) === active;
            return (
              <button key={keyOf(t)} type="button" className={`pm-thread${on ? " is-on" : ""}`} aria-current={on ? "true" : undefined} onClick={() => setActive(keyOf(t))}>
                <span className={`pm-thread-icon is-${t.channel}`}><Icon size={16} aria-hidden="true" /></span>
                <span className="pm-thread-text">
                  <span className="pm-thread-name">{ti.label(t)}</span>
                  <span className="pm-thread-sub">
                    {t.channel === "lender" ? "Lender" : t.channel === "internal" ? "Team only" : "With the student"}
                    {t.total ? ` · ${t.total} message${t.total === 1 ? "" : "s"}` : ""}
                  </span>
                </span>
                {t.unread > 0 && <span className="pm-unread" aria-label={`${t.unread} unread`}>{t.unread}</span>}
              </button>
            );
          })}
        </nav>
      )}
      {thread && (
        <MessageThread
          key={tKey}
          title={asLender ? `Conversation about ${studentName}` : thread.channel === "lender" ? `With ${thread.lender}` : thread.channel === "internal" ? "Internal notes" : `With ${studentName}`}
          audience={asLender ? "You and the student’s advisor team can read this. The student can’t." : audience}
          kinds={kinds}
          load={load}
          send={send}
          markRead={markRead}
          placeholder={thread.channel === "internal" ? "Write a note for your team…" : "Write a message…"}
          emptyText={thread.channel === "internal"
            ? "No notes yet. Notes here are seen only by your team."
            : "No messages yet. Use Query or Document request so it’s clear what you need."}
        />
      )}
    </div>
  );
}
