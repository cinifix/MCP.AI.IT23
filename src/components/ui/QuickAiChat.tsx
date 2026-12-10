import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Bot, LoaderCircle, Send, ShieldCheck, UserRound, X } from "lucide-react";
import { api } from "../../services/api";
import type { ChatTurn, ConversationThread } from "../../types";
import { formatDateTime } from "../../utils/format";

function storageKey(userId: string) {
  return `cini-fix-ai.ai-conversations.v1:${encodeURIComponent(userId)}`;
}

function createThread(): ConversationThread {
  const now = Date.now();
  return {
    id: `conv-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title: "Quick Ask Session",
    updatedAt: now,
    saved: false,
    messages: [],
  };
}

function readConversationStore(userId: string): {
  threads: ConversationThread[];
  activeThreadId: string | null;
} {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return { threads: [], activeThreadId: null };
    const saved = JSON.parse(raw) as {
      threads?: ConversationThread[];
      activeThreadId?: string;
    };
    const threads = Array.isArray(saved.threads)
      ? saved.threads.filter(
          (thread): thread is ConversationThread =>
            Boolean(thread) &&
            typeof thread.id === "string" &&
            typeof thread.title === "string" &&
            typeof thread.updatedAt === "number" &&
            typeof thread.saved === "boolean" &&
            Array.isArray(thread.messages)
        )
      : [];
    return {
      threads,
      activeThreadId: threads.some((thread) => thread.id === saved.activeThreadId)
        ? saved.activeThreadId!
        : threads[0]?.id ?? null,
    };
  } catch {
    return { threads: [], activeThreadId: null };
  }
}

function saveThread(userId: string, thread: ConversationThread) {
  const store = readConversationStore(userId);
  const exists = store.threads.some((item) => item.id === thread.id);
  const threads = exists
    ? store.threads.map((item) => (item.id === thread.id ? thread : item))
    : [thread, ...store.threads];
  try {
    window.localStorage.setItem(
      storageKey(userId),
      JSON.stringify({ threads, activeThreadId: thread.id })
    );
  } catch {
    // Keep quick chat usable even when browser storage is unavailable.
  }
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "AI assistant request failed.";
  if (/429|resource_exhausted|quota exceeded/i.test(message)) {
    return "The Gemini API quota has been reached. Please try again when the quota resets.";
  }
  if (/503|unavailable|high demand|overloaded/i.test(message)) {
    return "Gemini is temporarily busy. Please try again shortly.";
  }
  return message.length > 500 ? `${message.slice(0, 500)}…` : message;
}

export function QuickAiChat({
  open,
  userId,
  onClose,
  onOpenAssistant,
}: {
  open: boolean;
  userId: string;
  onClose: () => void;
  onOpenAssistant: () => void;
}) {
  const [thread, setThread] = useState<ConversationThread | null>(null);
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(frame);
    }

    setVisible(false);
    const timeout = window.setTimeout(() => setMounted(false), 320);
    return () => window.clearTimeout(timeout);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    const frame = window.requestAnimationFrame(() => {
      const prompt = dialog?.querySelector<HTMLElement>("#quick-ai-prompt");
      (prompt ?? dialog)?.focus();
    });
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
      ));
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
      } else if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault();
        focusable[focusable.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
        event.preventDefault();
        focusable[0].focus();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const store = readConversationStore(userId);
    const selected = store.threads.find((item) => item.id === store.activeThreadId) ?? store.threads[0] ?? createThread();
    setThread(selected);
    setMessages(selected.messages);
    setDraft("");
  }, [open, userId]);

  useEffect(() => {
    messagesRef.current?.scrollTo({
      top: messagesRef.current.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [messages, sending]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const prompt = draft.trim();
    if (!prompt || sending) return;

    const selectedThread = thread ?? createThread();
    const userTurn: ChatTurn = {
      id: `msg-${Date.now()}`,
      role: "user",
      content: prompt,
      timestamp: Date.now(),
    };
    const currentMessages = [...messages, userTurn];
    const nextThread: ConversationThread = {
      ...selectedThread,
      title: selectedThread.messages.length === 0
        ? `${prompt.slice(0, 42)}${prompt.length > 42 ? "..." : ""}`
        : selectedThread.title,
      updatedAt: Date.now(),
      messages: currentMessages,
    };

    setThread(nextThread);
    setMessages(currentMessages);
    setDraft("");
    setSending(true);
    try {
      saveThread(userId, nextThread);
      const response = await api.sendAiChat(
        currentMessages.slice(-12).map(({ role, content }) => ({ role, content }))
      );
      const assistantTurn: ChatTurn = {
        id: `msg-${Date.now()}-ai`,
        role: "assistant",
        content: response.reply,
        timestamp: Date.now(),
        trace: response.trace,
        pendingConfirmation: response.pendingConfirmation,
        confirmationState: response.pendingConfirmation ? "pending" : undefined,
      };
      const completedThread: ConversationThread = {
        ...nextThread,
        updatedAt: Date.now(),
        messages: [...currentMessages, assistantTurn],
      };
      saveThread(userId, completedThread);
      setThread(completedThread);
      setMessages(completedThread.messages);
    } catch (error) {
      const errorTurn: ChatTurn = {
        id: `msg-${Date.now()}-error`,
        role: "assistant",
        content: `Operation halted: ${errorMessage(error)}`,
        timestamp: Date.now(),
      };
      const failedThread: ConversationThread = {
        ...nextThread,
        updatedAt: Date.now(),
        messages: [...currentMessages, errorTurn],
      };
      try {
        saveThread(userId, failedThread);
      } catch {
        // Keep the reply visible even if browser storage is unavailable.
      }
      setThread(failedThread);
      setMessages(failedThread.messages);
    } finally {
      setSending(false);
    }
  };

  if (!mounted) return null;

  return (
    <div className="fixed inset-0 z-[60]">
      <div
        aria-hidden="true"
        onClick={() => onCloseRef.current()}
        className={`absolute inset-0 bg-black/65 transition-opacity duration-300 ease-out ${visible ? "opacity-100" : "opacity-0"}`}
      />
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal={open}
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`absolute inset-y-0 right-0 flex h-[100dvh] w-full flex-col border-l border-[#494253] bg-[#14121A] shadow-[-24px_0_80px_rgba(0,0,0,0.45)] transition-transform duration-300 ease-out sm:max-w-[480px] ${visible ? "translate-x-0" : "translate-x-full"}`}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#302B38] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#C9B6FF]/20 bg-[#C9B6FF]/10 text-[#C9B6FF]"><Bot size={18} /></span>
            <div>
              <h2 id={titleId} className="text-base font-semibold text-white">Ask Inventory Assistant</h2>
              <p className="mt-1 text-[11px] leading-5 text-[#A6A2AE]">Quick chat · Conversations are saved in the AI Assistant module.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close quick AI chat" className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-[#494253] text-[#A6A2AE] transition-colors hover:border-[#C9B6FF] hover:text-white"><X size={18} /></button>
        </header>

      <div className="flex min-h-0 flex-1 flex-col px-4 py-4 sm:px-5 sm:py-5">
        <div ref={messagesRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center px-5 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full border border-[#C9B6FF]/20 bg-[#C9B6FF]/10 text-[#C9B6FF]"><Bot size={22} /></span>
              <p className="mt-4 text-sm font-semibold text-white">What would you like to know?</p>
              <p className="mt-2 max-w-sm text-xs leading-5 text-[#A6A2AE]">Ask about inventory, low stock, expirations, sales, expenses, or investments.</p>
              <p className="mt-4 text-[11px] text-[#8F8B98]">This chat is saved with your AI Assistant conversations.</p>
            </div>
          )}

          {messages.map((message) => (
            <div key={message.id} className={`flex gap-2.5 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
              {message.role === "assistant" && <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#C9B6FF]/10 text-[#C9B6FF]"><Bot size={15} /></span>}
              <div className={`max-w-[88%] rounded-xl border px-3.5 py-3 ${message.role === "user" ? "border-[#C9B6FF]/15 bg-[#24202D]" : "border-[#302B38] bg-[#0A0910]"}`}>
                <div className="mb-1.5 flex items-center justify-between gap-4 text-[10px] text-[#8F8B98]"><span>{message.role === "user" ? "You" : "Inventory Assistant"}</span><time>{formatDateTime(message.timestamp)}</time></div>
                <p className="whitespace-pre-wrap break-words text-xs leading-5 text-white [overflow-wrap:anywhere]">{message.content}</p>
                {message.pendingConfirmation && message.confirmationState === "pending" && (
                  <div className="mt-3 rounded-lg border border-[#F4C76A]/30 bg-[#F4C76A]/[0.06] p-3">
                    <p className="flex items-center gap-2 text-[11px] font-medium text-[#F4C76A]"><ShieldCheck size={14} /> Confirmation required</p>
                    <p className="mt-1.5 text-[11px] leading-5 text-[#A6A2AE]">Review this proposed inventory change in the AI Assistant before it is applied.</p>
                    <button type="button" onClick={onOpenAssistant} className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C9B6FF] hover:text-white">Review in AI Assistant <ArrowRight size={13} /></button>
                  </div>
                )}
              </div>
              {message.role === "user" && <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#302B38] text-[#A6A2AE]"><UserRound size={14} /></span>}
            </div>
          ))}

          {sending && <div className="flex items-center gap-2 pl-9 text-[11px] text-[#A6A2AE]" role="status"><LoaderCircle size={14} className="animate-spin text-[#C9B6FF]" /> Inventory Assistant is thinking…</div>}
        </div>

        <form onSubmit={submit} className="mt-4 flex items-end gap-2 border-t border-[#302B38] pt-4">
          <label className="sr-only" htmlFor="quick-ai-prompt">Ask Inventory Assistant a question</label>
          <textarea
            id="quick-ai-prompt"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            rows={2}
            maxLength={2000}
            placeholder="Ask about your store…"
            className="min-h-[48px] max-h-28 min-w-0 flex-1 resize-y rounded-md border border-[#494253] bg-[#0A0910] px-3 py-2.5 text-xs text-white placeholder-[#8F8B98] focus:border-[#C9B6FF] focus:outline-none"
          />
          <button type="submit" disabled={sending || !draft.trim()} aria-label="Send message" className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-[#C9B6FF] text-[#0A0910] transition-colors hover:bg-[#D8CAFF] disabled:cursor-not-allowed disabled:opacity-50"><Send size={16} /></button>
        </form>
      </div>
      </section>
    </div>
  );
}
