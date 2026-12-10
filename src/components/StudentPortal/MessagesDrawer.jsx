import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import MessageThread from "../MessageThread/MessageThread";
import { fetchMyMessages, sendMyMessage, markMyMessagesRead } from "../../utils/applicantApi";
import "./MessagesDrawer.css";

// The student's conversation with their advisor team, as a side panel, so
// it can be opened from anywhere, including while filling in the form.
export default function MessagesDrawer({ advisor, onClose, onRead }) {
  const closeRef = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="md-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="md-panel" role="dialog" aria-modal="true" aria-label="Messages">
        <button type="button" ref={closeRef} className="md-close" onClick={onClose} aria-label="Close messages"><X size={18} /></button>
        <MessageThread
          title={advisor ? `With ${advisor} and the team` : "With your advisor team"}
          audience="Only you and your advisor team can read this"
          load={fetchMyMessages}
          send={({ body }) => sendMyMessage(body)}
          markRead={() => { markMyMessagesRead(); onRead?.(); }}
          placeholder="Ask a question or share an update…"
          emptyText="No messages yet. Ask a question here and your advisor will reply."
        />
      </aside>
    </div>
  );
}
