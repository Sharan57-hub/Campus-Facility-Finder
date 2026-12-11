import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Send, Sparkles, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  askCampusAi,
  buildAiPromptSuggestions,
  loadAiCampusContext,
  OPEN_AI_EVENT,
  type AiActionLink,
} from "@/features/ai/campusAi";

type ChatMessage = {
  id: string;
  sender: "user" | "assistant";
  text: string;
  highlights?: string[];
  actions?: AiActionLink[];
};

export function CampusAiAssistant({
  workspaceMode = "visitor",
}: {
  workspaceMode?: "visitor" | "student" | "faculty" | "admin";
}) {
  const { campusId } = useParams();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "assistant",
      text: "Hi! I am Campus AI. Ask me to find any building, room, facility, map node, or walking route on campus.",
    },
  ]);
  const listRef = useRef<HTMLDivElement | null>(null);

  const contextQuery = useQuery({
    queryKey: ["campus-ai-context", campusId ?? "primary"],
    queryFn: () => loadAiCampusContext(campusId),
    staleTime: 30_000,
  });

  const suggestions = useMemo(
    () => buildAiPromptSuggestions(contextQuery.data ?? null),
    [contextQuery.data],
  );

  async function submitQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || thinking) return;
    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setThinking(true);
    try {
      const ctx = contextQuery.data ?? (await loadAiCampusContext(campusId));
      const reply = await askCampusAi(trimmed, ctx ?? null, workspaceMode);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "assistant",
          text: reply.text,
          highlights: reply.highlights,
          actions: reply.actions,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "assistant",
          text: "I ran into a problem reading campus details. Please try again or browse the campus map.",
        },
      ]);
    } finally {
      setThinking(false);
    }
  }

  useEffect(() => {
    function handleOpenEvent(event: Event) {
      setOpen(true);
      const custom = event as CustomEvent<{ prompt?: string }>;
      if (custom.detail?.prompt) {
        void submitQuestion(custom.detail.prompt);
      }
    }
    window.addEventListener(OPEN_AI_EVENT, handleOpenEvent);
    return () => window.removeEventListener(OPEN_AI_EVENT, handleOpenEvent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campusId, contextQuery.data, workspaceMode]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open, thinking]);

  return (
    <div className="ai-widget-root">
      {open && (
        <section aria-label="Campus AI assistant" className="ai-drawer" role="dialog">
          <header className="ai-drawer-header">
            <div className="ai-drawer-title">
              <span className="ai-badge-icon">
                <Sparkles size={16} aria-hidden="true" />
              </span>
              <div>
                <strong>Campus AI</strong>
                <small>
                  {contextQuery.data ? `Synced with ${contextQuery.data.campusName}` : "REVA University assistant"}
                </small>
              </div>
            </div>
            <button
              aria-label="Close Campus AI"
              className="ai-close-btn"
              onClick={() => setOpen(false)}
              type="button"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </header>

          <div className="ai-suggestions-bar" aria-label="AI suggested prompts">
            {suggestions.map((prompt) => (
              <button
                className="ai-prompt-chip"
                key={prompt}
                onClick={() => void submitQuestion(prompt)}
                type="button"
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="ai-messages" ref={listRef}>
            {messages.map((msg) => (
              <article className={`ai-msg ai-msg-${msg.sender}`} key={msg.id}>
                <p>{msg.text}</p>
                {!!msg.highlights?.length && (
                  <ul className="ai-highlights">
                    {msg.highlights.map((item, idx) => (
                      <li key={`${msg.id}-h-${idx}`}>{item}</li>
                    ))}
                  </ul>
                )}
                {!!msg.actions?.length && (
                  <div className="ai-msg-actions">
                    {msg.actions.map((action) => (
                      <Link
                        className={`ai-action-link ${action.variant === "primary" ? "primary" : ""}`}
                        key={`${msg.id}-${action.to}`}
                        onClick={() => setOpen(false)}
                        to={action.to}
                      >
                        {action.label}
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            ))}
            {thinking && (
              <article className="ai-msg ai-msg-assistant">
                <p className="muted">Searching campus map &amp; facilities…</p>
              </article>
            )}
          </div>

          <form
            className="ai-input-row"
            onSubmit={(event) => {
              event.preventDefault();
              void submitQuestion(input);
            }}
          >
            <input
              aria-label="Ask Campus AI"
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about buildings, rooms, routes…"
              value={input}
            />
            <button
              aria-label="Send message to Campus AI"
              className="ai-send-btn"
              disabled={thinking || !input.trim()}
              type="submit"
            >
              <Send size={15} aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      <button
        aria-expanded={open}
        aria-label={open ? "Close Campus AI" : "Ask Campus AI"}
        className="ai-fab"
        onClick={() => setOpen((prev) => !prev)}
        type="button"
      >
        <Bot size={18} aria-hidden="true" />
        <span>Campus AI</span>
      </button>
    </div>
  );
}
