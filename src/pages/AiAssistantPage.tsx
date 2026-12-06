import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Bookmark,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  Plus,
  RefreshCw,
  Search,
  Send,
  Server,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { api } from "../services/api";
import type {
  AiStatusResponse,
  ChatTurn,
  ConversationThread,
  McpTraceStep,
  PendingAdjustmentConfirmation,
} from "../types";
import { formatDateTime } from "../utils/format";

const SUGGESTED_PROMPTS = [
  "Show me today's sales.",
  "Which products are running low?",
  "Give me a monthly business overview.",
  "Which products are expiring soon?",
  "How many products do I have?",
  "Add 20 units to Coca-Cola 1L.",
  "Which products generate the most sales?",
];

function createNewThread(): ConversationThread {
  return {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: "New Operations Session",
    updatedAt: Date.now(),
    saved: false,
    messages: [],
  };
}

function readSavedThreads(userId: string): {
  threads: ConversationThread[];
  activeThreadId: string;
} {
  const fallback = createNewThread();
  try {
    const serialized = window.localStorage.getItem(
      `cini-fix-ai.ai-conversations.v1:${encodeURIComponent(userId)}`
    );
    if (!serialized) return { threads: [fallback], activeThreadId: fallback.id };

    const saved = JSON.parse(serialized) as {
      threads?: ConversationThread[];
      activeThreadId?: string;
    };
    if (!Array.isArray(saved.threads)) {
      return { threads: [fallback], activeThreadId: fallback.id };
    }

    const threads = saved.threads.filter(
      (thread): thread is ConversationThread =>
        Boolean(thread) &&
        typeof thread.id === "string" &&
        typeof thread.title === "string" &&
        typeof thread.updatedAt === "number" &&
        typeof thread.saved === "boolean" &&
        Array.isArray(thread.messages)
    );
    const restoredThreads = threads.length > 0 ? threads : [fallback];
    const activeThreadId = restoredThreads.some(
      (thread) => thread.id === saved.activeThreadId
    )
      ? saved.activeThreadId!
      : restoredThreads[0].id;
    return { threads: restoredThreads, activeThreadId };
  } catch {
    return { threads: [fallback], activeThreadId: fallback.id };
  }
}

function formatAiError(error: unknown): string {
  const message = error instanceof Error ? error.message : "AI assistant request failed.";
  if (/429|resource_exhausted|quota exceeded/i.test(message)) {
    return "The Gemini API quota has been reached. Check your Google AI Studio plan or billing, then try again when the quota resets.";
  }
  if (/503|unavailable|high demand|overloaded/i.test(message)) {
    return "Gemini is temporarily busy. Please try again shortly.";
  }
  return message.length > 600 ? `${message.slice(0, 600)}…` : message;
}

function FormattedMessageText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-white">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        const segments = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={i} className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {segments.map((seg, j) => {
              if (seg.startsWith("**") && seg.endsWith("**")) {
                return (
                  <strong key={j} className="font-semibold text-[#C9B6FF]">
                    {seg.slice(2, -2)}
                  </strong>
                );
              }
              return <span key={j}>{seg}</span>;
            })}
          </p>
        );
      })}
    </div>
  );
}

function TraceCollapsible({ trace }: { trace: McpTraceStep[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!trace || trace.length === 0) return null;

  return (
    <div className="mt-3 border border-[#302B38] bg-[#0A0910] rounded-md overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full px-3.5 py-2 flex items-center justify-between text-xs hover:bg-[#191720]/70 transition-colors"
      >
        <span className="flex items-center gap-2 text-[#C9B6FF] font-medium">
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
          <span>
            MCP Execution Pipeline · {trace.length}{" "}
            {trace.length === 1 ? "tool call" : "tool calls"}
          </span>
        </span>
        <span className="text-[11px] text-[#77717F] font-mono-num">
          {trace.map((t) => t.toolName).join(" → ")}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-[#302B38] p-3.5 space-y-3 text-xs">
          <div className="text-[11px] text-[#A6A2AE] font-mono-num">
            AI Intent → Tool Selection → MCP Streamable HTTP → Convex Database → Grounded Response
          </div>
          {trace.map((step) => (
            <div
              key={step.step}
              className="p-3 rounded bg-[#14121A] border border-[#302B38] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num font-semibold text-[#C9B6FF]">
                  {step.step}. {step.toolName}
                </span>
                <span
                  className={`font-mono-num text-[11px] ${
                    step.status === "error"
                      ? "text-[#FF5B5B]"
                      : step.status === "awaiting_confirmation"
                      ? "text-[#FF5B1F]"
                      : "text-[#68C99A]"
                  }`}
                >
                  {step.status} · {step.durationMs}ms
                </span>
              </div>
              <p className="text-[#A6A2AE]">{step.summary}</p>
              <div className="grid sm:grid-cols-2 gap-2">
                <div>
                  <p className="text-[10px] text-[#77717F] mb-1">Arguments</p>
                  <pre className="p-2 rounded bg-[#0A0910] border border-[#302B38] text-[11px] font-mono-num text-[#A6A2AE] overflow-x-auto max-h-32">
                    {JSON.stringify(step.args, null, 2)}
                  </pre>
                </div>
                {step.result !== undefined && (
                  <div>
                    <p className="text-[10px] text-[#77717F] mb-1">Convex MCP Payload</p>
                    <pre className="p-2 rounded bg-[#0A0910] border border-[#302B38] text-[11px] font-mono-num text-[#A6A2AE] overflow-x-auto max-h-32">
                      {JSON.stringify(step.result, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AiAssistantPage({
  currentUserId,
  onNotify,
}: {
  currentUserId: string;
  onNotify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const [initialThreads] = useState(() => readSavedThreads(currentUserId));
  const [threads, setThreads] = useState<ConversationThread[]>(initialThreads.threads);
  const [activeThreadId, setActiveThreadId] = useState<string>(initialThreads.activeThreadId);
  const [threadSearch, setThreadSearch] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"threads" | "chat" | "inspector">("chat");

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const [mcpStatus, setMcpStatus] = useState<AiStatusResponse | null>(null);
  const [recentToolRuns, setRecentToolRuns] = useState<
    Array<{ toolName: string; status: string; durationMs: number; at: number }>
  >([]);

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        `cini-fix-ai.ai-conversations.v1:${encodeURIComponent(currentUserId)}`,
        JSON.stringify({ threads, activeThreadId })
      );
    } catch {
      onNotify("error", "Conversation storage is full", "Your chat history could not be saved in this browser.");
    }
  }, [activeThreadId, currentUserId, onNotify, threads]);

  const refreshMcpStatus = useCallback(async () => {
    try {
      const status = await api.getAiStatus();
      setMcpStatus(status);
    } catch (err) {
      onNotify(
        "error",
        "Failed to check MCP status",
        err instanceof Error ? err.message : undefined
      );
    }
  }, [onNotify]);

  useEffect(() => {
    void refreshMcpStatus();
  }, [refreshMcpStatus]);

  const activeThread =
    threads.find((t) => t.id === activeThreadId) ?? threads[0];

  useEffect(() => {
    const container = messagesContainerRef.current;
    container?.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }, [activeThread?.messages.length, activeThreadId, sending]);

  const startNewThread = () => {
    const fresh = createNewThread();
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setMobilePanel("chat");
  };

  const toggleSaveThread = (id: string) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === id ? { ...t, saved: !t.saved } : t))
    );
  };

  const sendMessage = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || sending) return;

    const userTurn: ChatTurn = {
      id: `msg-${Date.now()}`,
      role: "user",
      content: clean,
      timestamp: Date.now(),
    };

    const currentMessages = [...activeThread.messages, userTurn];
    const nextTitle =
      activeThread.messages.length === 0
        ? clean.slice(0, 42) + (clean.length > 42 ? "..." : "")
        : activeThread.title;

    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? { ...t, title: nextTitle, updatedAt: Date.now(), messages: currentMessages }
          : t
      )
    );
    setInput("");
    setSending(true);

    try {
      // Keep every turn in browser storage, but send only the latest context
      // window to the model so older threads don't make each request slower.
      const apiMessages = currentMessages.slice(-12).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await api.sendAiChat(apiMessages);

      if (res.trace && res.trace.length > 0) {
        setRecentToolRuns((prev) =>
          [
            ...res.trace.map((t) => ({
              toolName: t.toolName,
              status: t.status,
              durationMs: t.durationMs,
              at: Date.now(),
            })),
            ...prev,
          ].slice(0, 12)
        );
      }

      const assistantTurn: ChatTurn = {
        id: `msg-${Date.now()}-ai`,
        role: "assistant",
        content: res.reply,
        timestamp: Date.now(),
        trace: res.trace,
        pendingConfirmation: res.pendingConfirmation,
        confirmationState: res.pendingConfirmation ? "pending" : undefined,
      };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                updatedAt: Date.now(),
                messages: [...currentMessages, assistantTurn],
              }
            : t
        )
      );
    } catch (err) {
      const errMsg = formatAiError(err);
      const errorTurn: ChatTurn = {
        id: `msg-${Date.now()}-err`,
        role: "assistant",
        content: `Operation halted: ${errMsg}`,
        timestamp: Date.now(),
      };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                updatedAt: Date.now(),
                messages: [...currentMessages, errorTurn],
              }
            : t
        )
      );
      onNotify("error", "AI Request Error", errMsg);
    } finally {
      setSending(false);
    }
  };

  const handleConfirmAdjustment = async (
    turnId: string,
    confirmation: PendingAdjustmentConfirmation
  ) => {
    setConfirmingId(confirmation.confirmationId);
    try {
      const res = await api.confirmAiAdjustment(confirmation);
      setRecentToolRuns((prev) =>
        [
          ...res.trace.map((t) => ({
            toolName: t.toolName,
            status: t.status,
            durationMs: t.durationMs,
            at: Date.now(),
          })),
          ...prev,
        ].slice(0, 12)
      );

      const followUpTurn: ChatTurn = {
        id: `msg-${Date.now()}-confirmed`,
        role: "assistant",
        content: res.reply,
        timestamp: Date.now(),
        trace: res.trace,
      };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                updatedAt: Date.now(),
                messages: [
                  ...t.messages.map((m) =>
                    m.id === turnId
                      ? { ...m, confirmationState: "confirmed" as const }
                      : m
                  ),
                  followUpTurn,
                ],
              }
            : t
        )
      );
      onNotify(
        "success",
        "MCP Adjustment Confirmed",
        `${confirmation.productName} updated in Convex.`
      );
    } catch (err) {
      onNotify(
        "error",
        "Confirmation Failed",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setConfirmingId(null);
    }
  };

  const handleCancelAdjustment = (turnId: string) => {
    const cancelTurn: ChatTurn = {
      id: `msg-${Date.now()}-cancelled`,
      role: "assistant",
      content: "Adjustment cancelled. No inventory records were modified in Convex.",
      timestamp: Date.now(),
    };
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              updatedAt: Date.now(),
              messages: [
                ...t.messages.map((m) =>
                  m.id === turnId
                    ? { ...m, confirmationState: "cancelled" as const }
                    : m
                ),
                cancelTurn,
              ],
            }
          : t
      )
    );
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const visibleThreads = threads
    .filter((t) => (savedOnly ? t.saved : true))
    .filter((t) =>
      threadSearch.trim()
        ? t.title.toLowerCase().includes(threadSearch.trim().toLowerCase())
        : true
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            CINI FIX AI Workspace
          </h1>
          <p className="text-xs sm:text-sm text-[#A6A2AE] mt-1 max-w-3xl leading-relaxed">
            Natural-language inventory agent connected to live Convex records via Model Context
            Protocol.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1 rounded-md border border-[#302B38] bg-[#14121A] p-1 lg:hidden">
        {([
          ["threads", "Chats"],
          ["chat", "Assistant"],
          ["inspector", "MCP Status"],
        ] as const).map(([panel, label]) => (
          <button
            key={panel}
            type="button"
            onClick={() => setMobilePanel(panel)}
            className={`rounded px-2 py-2 text-[11px] font-medium transition-colors ${
              mobilePanel === panel ? "bg-[#25212D] text-[#C9B6FF]" : "text-[#A6A2AE] hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Three panes on desktop, switchable panels on mobile. */}
      <div className="grid h-[calc(100dvh-16rem)] min-h-[420px] grid-cols-1 gap-3 lg:h-[calc(100dvh-13rem)] lg:min-h-[520px] lg:grid-cols-12 lg:gap-4">
        {/* LEFT PANEL: Conversations */}
        <div className={`${mobilePanel === "threads" ? "flex" : "hidden"} lg:col-span-3 min-h-0 bg-[#14121A] border border-[#302B38] rounded-md flex-col overflow-hidden lg:flex`}>
          <div className="p-3 sm:p-3.5 border-b border-[#302B38] space-y-2.5">
            <button
              type="button"
              onClick={startNewThread}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Conversation</span>
            </button>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#77717F] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Search threads..."
                className="w-full pl-8 pr-2.5 py-1.5 bg-[#0A0910] border border-[#302B38] rounded text-xs text-white placeholder-[#77717F] focus:outline-none focus:border-[#C9B6FF]"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-[#0A0910] border border-[#302B38] rounded">
              <button
                type="button"
                onClick={() => setSavedOnly(false)}
                className={`flex-1 py-1 text-[11px] font-medium rounded ${
                  !savedOnly ? "bg-[#191720] text-[#C9B6FF]" : "text-[#77717F]"
                }`}
              >
                Recent
              </button>
              <button
                type="button"
                onClick={() => setSavedOnly(true)}
                className={`flex-1 py-1 text-[11px] font-medium rounded ${
                  savedOnly ? "bg-[#191720] text-[#C9B6FF]" : "text-[#77717F]"
                }`}
              >
                Saved
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain divide-y divide-[#302B38]">
            {visibleThreads.length === 0 ? (
              <p className="p-4 text-xs text-[#77717F]">No conversations found.</p>
            ) : (
              visibleThreads.map((t) => {
                const isActive = t.id === activeThread.id;
                return (
                  <div
                    key={t.id}
                    className={`px-3.5 py-3 flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                      isActive ? "bg-[#191720]" : "hover:bg-[#191720]/50"
                    }`}
                    onClick={() => {
                      setActiveThreadId(t.id);
                      setMobilePanel("chat");
                    }}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-medium truncate ${
                          isActive ? "text-[#C9B6FF]" : "text-white"
                        }`}
                      >
                        {t.title}
                      </p>
                      <p className="text-[11px] text-[#77717F] mt-0.5">
                        {t.messages.length} msgs · {formatDateTime(t.updatedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSaveThread(t.id);
                      }}
                      title={t.saved ? "Remove bookmark" : "Save conversation"}
                      className={`p-1 rounded ${
                        t.saved
                          ? "text-[#C9B6FF]"
                          : "text-[#77717F] hover:text-white"
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* CENTER PANEL: Main Chat Area */}
        <div className={`${mobilePanel === "chat" ? "flex" : "hidden"} lg:col-span-6 min-h-0 bg-[#14121A] border border-[#302B38] rounded-md flex-col overflow-hidden lg:flex`}>
          <div className="px-3 sm:px-5 py-3 border-b border-[#302B38] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Bot className="w-4 h-4 text-[#C9B6FF]" />
              <div>
                <p className="text-xs sm:text-sm font-semibold text-white">CINI FIX AI Operations Agent</p>
                <p className="text-[10px] sm:text-[11px] text-[#77717F]">
                  Grounded in live Convex records via MCP
                </p>
              </div>
            </div>
          </div>

          <div ref={messagesContainerRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5 space-y-4 sm:space-y-5">
            {activeThread.messages.length === 0 ? (
              <div className="py-6 space-y-6">
                <div>
                  <p className="text-xs font-medium text-[#C9B6FF]">
                    Ready for MCP Tool Orchestration
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-white mt-1">
                    Ask anything about stock, sales, or restocking
                  </h2>
                  <p className="text-xs text-[#A6A2AE] mt-2 leading-relaxed max-w-lg">
                    Every answer is queried directly from your Convex database through
                    registered MCP tools. Stock updates always ask for your explicit
                    confirmation first.
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#77717F] mb-2.5">
                    Suggested operational prompts
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {SUGGESTED_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="text-left px-3.5 py-2.5 rounded-md bg-[#0A0910] border border-[#302B38] hover:border-[#C9B6FF]/60 text-xs text-[#A6A2AE] hover:text-white transition-colors"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              activeThread.messages.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex flex-col ${
                    turn.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[96%] sm:max-w-[92%] rounded-md px-3 sm:px-4 py-3 border ${
                      turn.role === "user"
                        ? "bg-[#191720] border-[#302B38]"
                        : "bg-[#0A0910] border-[#302B38]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1.5">
                      <span
                        className={`text-[11px] font-medium ${
                          turn.role === "user" ? "text-[#A6A2AE]" : "text-[#C9B6FF]"
                        }`}
                      >
                        {turn.role === "user" ? "You" : "CINI FIX AI"}
                      </span>
                      <span className="text-[10px] text-[#77717F] font-mono-num">
                        {formatDateTime(turn.timestamp)}
                      </span>
                    </div>

                    <FormattedMessageText text={turn.content} />

                    {turn.trace && <TraceCollapsible trace={turn.trace} />}

                    {/* Explicit Confirmation Dialog for Sensitive Stock Mutation */}
                    {turn.pendingConfirmation && turn.confirmationState === "pending" && (
                      <div className="mt-4 p-4 rounded-md bg-[#14121A] border border-[#FF5B1F]/60 space-y-3">
                        <div className="flex items-start gap-2.5">
                          <ShieldAlert className="w-4 h-4 text-[#FF5B1F] shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs font-semibold text-white">
                              Authorization & Confirmation Required
                            </p>
                            <p className="text-[11px] text-[#A6A2AE] mt-0.5">
                              Review the proposed Convex inventory adjustment before executing
                              MCP tool <code className="font-mono-num text-[#C9B6FF]">create_inventory_adjustment</code>.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#302B38] text-xs">
                          <div>
                            <p className="text-[10px] text-[#77717F]">Product</p>
                            <p className="font-medium text-white">
                              {turn.pendingConfirmation.productName}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-[#77717F]">Operation</p>
                            <p className="font-mono-num text-[#C9B6FF] uppercase">
                              {turn.pendingConfirmation.adjustmentType}{" "}
                              {turn.pendingConfirmation.quantity}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-[#77717F]">Stock Change</p>
                            <p className="font-mono-num text-white">
                              {turn.pendingConfirmation.currentQuantity} →{" "}
                              {turn.pendingConfirmation.projectedQuantity}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-[#77717F]">Reason</p>
                            <p className="text-[#A6A2AE] truncate">
                              {turn.pendingConfirmation.reason}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2.5 pt-2">
                          <button
                            type="button"
                            onClick={() => handleCancelAdjustment(turn.id)}
                            disabled={
                              confirmingId === turn.pendingConfirmation.confirmationId
                            }
                            className="px-3.5 py-1.5 rounded-md border border-[#302B38] text-xs font-medium text-[#A6A2AE] hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleConfirmAdjustment(
                                turn.id,
                                turn.pendingConfirmation!
                              )
                            }
                            disabled={
                              confirmingId === turn.pendingConfirmation.confirmationId
                            }
                            className="px-4 py-1.5 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] text-xs font-medium text-white transition-colors"
                          >
                            {confirmingId === turn.pendingConfirmation.confirmationId
                              ? "Executing MCP..."
                              : "Confirm Adjustment"}
                          </button>
                        </div>
                      </div>
                    )}

                    {turn.pendingConfirmation && turn.confirmationState === "confirmed" && (
                      <div className="mt-3 flex items-center gap-2 text-xs text-[#68C99A]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirmed and executed via MCP</span>
                      </div>
                    )}

                    {turn.pendingConfirmation && turn.confirmationState === "cancelled" && (
                      <p className="mt-3 text-xs text-[#77717F]">
                        Operation cancelled by user
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="bg-[#0A0910] border border-[#302B38] rounded-md px-4 py-3 max-w-md">
                <p className="text-xs font-medium text-[#C9B6FF]">
                  AI Thinking · Discovering & executing MCP tools...
                </p>
                <p className="text-[11px] text-[#77717F] mt-1">
                  Querying Convex Cloud records via Streamable HTTP
                </p>
              </div>
            )}
          </div>

          <form
            onSubmit={handleFormSubmit}
            className="p-2.5 sm:p-3.5 border-t border-[#302B38] bg-[#14121A] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Ask about stock levels, monthly sales, or restock adjustments..."
              className="min-w-0 flex-1 px-3 py-2.5 bg-[#0A0910] border border-[#302B38] rounded-md text-xs text-white placeholder-[#77717F] focus:outline-none focus:border-[#C9B6FF]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-[#FF5B1F] hover:bg-[#e84f17] disabled:opacity-50 text-xs font-medium text-white transition-colors shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
        </div>

        {/* RIGHT PANEL: MCP Server Inspector */}
        <div className={`${mobilePanel === "inspector" ? "flex" : "hidden"} lg:col-span-3 min-h-0 bg-[#14121A] border border-[#302B38] rounded-md flex-col overflow-hidden lg:flex`}>
          <div className="px-4 py-3.5 border-b border-[#302B38] flex items-center justify-between">
            <p className="text-xs font-semibold text-white">MCP Runtime Inspector</p>
            <button
              type="button"
              onClick={refreshMcpStatus}
              className="p-1.5 text-[#A6A2AE] hover:text-white rounded border border-[#302B38]"
              aria-label="Refresh MCP status"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>

          <div className="min-h-0 p-4 space-y-5 overflow-y-auto overscroll-contain flex-1 text-xs">
            {/* Connection States */}
            <div className="space-y-2.5">
              <div className="p-3 rounded bg-[#0A0910] border border-[#302B38] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[#A6A2AE]">
                    <Server className="w-3.5 h-3.5 text-[#C9B6FF]" />
                    MCP Server
                  </span>
                  <span
                    className={
                      mcpStatus?.connected ? "text-[#68C99A] font-medium" : "text-[#FF5B5B]"
                    }
                  >
                    {mcpStatus?.connected ? "Connected" : "Disconnected"}
                  </span>
                </div>
                <p className="text-[11px] font-mono-num text-[#77717F] truncate">
                  {mcpStatus?.serverUrl || "/mcp"}
                </p>
              </div>

              <div className="p-3 rounded bg-[#0A0910] border border-[#302B38] flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[#A6A2AE]">
                  <Database className="w-3.5 h-3.5 text-[#C9B6FF]" />
                  Convex Cloud
                </span>
                <span
                  className={
                    mcpStatus?.convexConfigured
                      ? "text-[#68C99A] font-medium"
                      : "text-[#F4C76A]"
                  }
                >
                  {mcpStatus?.convexConfigured ? "Configured" : "Not configured"}
                </span>
              </div>
            </div>

            {/* Discovered MCP Tools */}
            <div>
              <p className="text-[11px] font-medium text-[#77717F] mb-2">
                Discovered MCP Tools ({mcpStatus?.tools.length ?? 0})
              </p>
              <div className="space-y-2">
                {(mcpStatus?.tools ?? []).map((tool) => (
                  <div
                    key={tool.name}
                    className="p-2.5 rounded bg-[#0A0910] border border-[#302B38]"
                  >
                    <p className="font-mono-num text-[11px] font-semibold text-[#C9B6FF] flex items-center gap-1.5">
                      <Wrench className="w-3 h-3 shrink-0" />
                      <span className="truncate">{tool.name}</span>
                    </p>
                    <p className="text-[11px] text-[#A6A2AE] mt-1 leading-relaxed">
                      {tool.description}
                    </p>
                  </div>
                ))}
                {mcpStatus && mcpStatus.tools.length === 0 && (
                  <p className="text-[11px] text-[#FF5B5B]">
                    {mcpStatus.error || "No tools discovered."}
                  </p>
                )}
              </div>
            </div>

            {/* Recent Tool Executions */}
            <div>
              <p className="text-[11px] font-medium text-[#77717F] mb-2">
                Recent Tool Executions
              </p>
              {recentToolRuns.length === 0 ? (
                <p className="text-[11px] text-[#77717F]">
                  Tool executions in this session will appear here.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {recentToolRuns.map((run, idx) => (
                    <div
                      key={idx}
                      className="px-2.5 py-2 rounded bg-[#0A0910] border border-[#302B38] flex items-center justify-between gap-2"
                    >
                      <span className="font-mono-num text-[11px] text-white truncate">
                        {run.toolName}
                      </span>
                      <span
                        className={`font-mono-num text-[10px] shrink-0 ${
                          run.status === "error"
                            ? "text-[#FF5B5B]"
                            : run.status === "awaiting_confirmation"
                            ? "text-[#FF5B1F]"
                            : "text-[#68C99A]"
                        }`}
                      >
                        {run.durationMs}ms
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
