// One place to show an error as a pop-up, so a failure is never a line of
// text at the top of a long page that nobody sees. Any screen calls
// showError(); <ErrorDialogHost /> (mounted once in App) shows it.
//
//   showError({ title, message, hint, file, onRetry, retryLabel })
//   showError(err, { title: "Couldn't replace the document", file })
//
// `message` says what happened, `hint` what to do about it. When only a
// message is given, a sentence starting with "Please" (the server's own
// "what to upload instead") is split off as the hint.

const listeners = new Set();

export function subscribeErrors(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const NETWORK = /failed to fetch|networkerror|load failed|network error/i;

function guessHint(message, err) {
  if (err?.name === "TimeoutError" || err?.name === "AbortError" || /took too long|timed? ?out/i.test(message)) {
    return "Check your internet connection and try again. A smaller or clearer file is quicker.";
  }
  if (err instanceof TypeError || NETWORK.test(message)) {
    return "Check your internet connection, then try again.";
  }
  if (/password|locked/i.test(message)) return "Unlock the PDF (remove its password), then upload the unlocked copy.";
  if (/limit is|too large|smaller file/i.test(message)) return "Choose a smaller file, or compress it first.";
  if (/session|sign in again|unauthori[sz]ed|expired/i.test(message)) return "Sign in again, then repeat what you were doing.";
  if (/internal server error|server error/i.test(message)) return "Something went wrong on our side. Wait a moment and try again; if it keeps happening, tell your admin.";
  return "";
}

function splitHint(message) {
  const at = message.search(/(?<=[.!?])\s+Please\s/);
  if (at < 0) return [message, ""];
  return [message.slice(0, at).trim(), message.slice(at).trim()];
}

export function showError(input, extra = {}) {
  const fromError = input instanceof Error || (input && typeof input === "object" && "message" in input && !("title" in input) && !("hint" in input));
  const base = typeof input === "string" ? { message: input }
    : fromError ? { message: input.message, rejected: Boolean(input.rejected), err: input }
    : { ...(input || {}) };
  const opts = { ...base, ...extra };

  let message = String(opts.message || "").trim() || "Something went wrong. Please try again.";
  let hint = opts.hint;
  if (hint === undefined) {
    const [what, please] = splitHint(message);
    message = what;
    hint = please || guessHint(message, opts.err);
  }
  if (opts.err instanceof TypeError || NETWORK.test(message)) message = "We couldn't reach the server.";

  const entry = {
    id: Date.now() + Math.random(),
    tone: opts.rejected ? "rejected" : "error",
    title: opts.title || (opts.rejected ? "This file wasn't accepted" : "That didn't work"),
    message,
    hint,
    file: opts.file || "",
    onRetry: opts.onRetry || null,
    retryLabel: opts.retryLabel || "Try again",
  };
  listeners.forEach((fn) => fn(entry));
  return entry.id;
}
