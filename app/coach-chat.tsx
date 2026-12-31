"use client";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  Dumbbell,
  Flame,
  MessageCirclePlus,
  ShieldCheck,
  Sparkles,
  Utensils,
} from "lucide-react";
import { motion } from "motion/react";
import { ask, db } from "../lib/client";
import { summary, chatText, type Turn } from "../lib/chat";
import type { Data } from "../lib/model";
import "./coach-chat.css";

const prompts = [
  {
    Icon: Dumbbell,
    label: "Training",
    text: "How can I stay consistent with my workouts?",
    tip: "Choose a regular training time and pair it with something you already do, like leaving class. Keep a shorter routine ready for busy days.",
  },
  {
    Icon: Utensils,
    label: "Nutrition",
    text: "How can I get more protein at breakfast?",
    tip: "Try adding yogurt to oats or pairing toast with eggs. Pick something you enjoy and can prepare easily on busy mornings.",
  },
  {
    Icon: Flame,
    label: "Progress",
    text: "How should I review my progress this week?",
    tip: "Look for patterns across your weekly logs. Compare training consistency and energy alongside your weight trend, and leave room for missing entries.",
  },
];
type Usage = { remaining: number; reserved: number };

export function CoachChat({
  active,
  data,
  day,
}: {
  active: boolean;
  data: Data;
  day: string;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, write] = useState("");
  const [pending, wait] = useState("");
  const [error, warn] = useState("");
  const [share, allow] = useState(false);
  const [expanded, expand] = useState(false);
  const [usage, count] = useState<Usage | null>(
    db ? null : { remaining: 18, reserved: 2 },
  );
  const [revision, refresh] = useState(0);
  const [start, setStart] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const journal = summary(data, day, draft);
  useEffect(() => {
    if (!active || !db) return;
    let alive = true;
    const load = () =>
      ask("usage", "status")
        .then((v) => {
          if (alive) count(v);
        })
        .catch(() => {
          if (alive) count(null);
        });
    load();
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      window.removeEventListener("focus", load);
    };
  }, [active, day, revision]);
  useEffect(() => {
    if (active && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [active, turns, pending, error, expanded]);
  if (!active) return null;
  const empty = !turns.length && !pending;
  async function send() {
    const question = draft.trim();
    if (!question || pending || usage?.remaining === 0) return;
    const payload = chatText(
      question,
      turns.slice(start),
      share ? journal : undefined,
    );
    wait(question);
    warn("");
    write("");
    expand(false);
    try {
      let answer: string;
      if (db) {
        const reply = await ask("chat", payload, undefined, true);
        if (typeof reply.text !== "string" || !reply.text.trim()) throw Error();
        answer = reply.text;
      } else {
        await new Promise((resolve) => setTimeout(resolve, 520));
        const match = prompts.find((p) => p.text === question);
        answer =
          "Sample response · " +
          (share
            ? "For your goal of “" + journal.Goal + "”, start small. "
            : "") +
          (match?.tip ??
            "This preview uses sample answers. Try a suggested question to explore the coach.");
      }
      setTurns([...turns, { question, answer }]);
      count((u) => u && { ...u, remaining: Math.max(0, u.remaining - 1) });
    } catch (e) {
      write(question);
      warn(
        e instanceof Error &&
          /^(Daily AI|Check your|Sign in|AI is unavailable)/.test(e.message)
          ? e.message
          : "Couldn’t reach your coach. Your question is ready to retry.",
      );
    } finally {
      wait("");
      refresh((x) => x + 1);
    }
  }
  return (
    <motion.div
      className="op-chat"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="chat-bar">
        <span title="Shared with meal scans, workout imports and habit tips. Resets at local midnight.">
          <Sparkles size={16} />
          {!db ? "Demo · " : ""}
          {usage
            ? usage.remaining +
              (usage.remaining === 1
                ? " request left today"
                : " requests left today")
            : "Allowance unavailable"}
        </span>
        <button
          disabled={!!pending || (!turns.length && !draft && !error && !share)}
          onClick={() => {
            setTurns([]);
            setStart(0);
            write("");
            warn("");
            allow(false);
            expand(false);
            input.current?.focus();
          }}
        >
          <MessageCirclePlus size={17} />
          New chat
        </button>
      </div>
      <div className="chat-log" ref={log} role="log" aria-label="Conversation">
        {empty ? (
          <div className="chat-start">
            <div className="chat-wave" aria-hidden="true">
              <svg viewBox="0 0 920 144" preserveAspectRatio="none">
                {Array.from({ length: 29 }, (_, i) => (
                  <path
                    key={i}
                    d={`M0 ${70 + i * 1.2} C180 ${-62 + i * 5},290 ${215 - i * 5},460 73 C620 ${-52 + i * 4},740 ${195 - i * 5},920 ${96 - i * 1.7}`}
                  />
                ))}
              </svg>
              <span>
                <Activity size={37} />
              </span>
            </div>
            <h2>What’s on your mind?</h2>
            <p>Ask about training, meals or your next small step.</p>
            <div className="chat-prompts">
              {prompts.map(({ Icon, label, text }) => (
                <button
                  key={label}
                  onClick={() => {
                    write(text);
                    warn("");
                    input.current?.focus();
                  }}
                >
                  <strong>
                    <Icon size={17} />
                    {label}
                    <ArrowUpRight size={16} />
                  </strong>
                  {text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="chat-thread">
            {turns.map(({ question, answer }, i) => (
              <div key={i}>
                <p className="chat-question">{question}</p>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="chat-answer"
                >
                  <span>
                    <Activity size={18} />
                  </span>
                  <p>{answer}</p>
                </motion.div>
              </div>
            ))}
            {pending && (
              <>
                <p className="chat-question">{pending}</p>
                <div className="chat-answer">
                  <span>
                    <Activity size={18} />
                  </span>
                  Thinking…
                </div>
              </>
            )}
          </div>
        )}
      </div>
      <div className="chat-bottom">
        {error && <p role="alert">{error}</p>}
        {usage?.remaining === 0 && (
          <p>Daily limit reached. Try again after local midnight.</p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {expanded && (
            <div className="chat-details">
              <strong>Journal summary for this question</strong>
              {Object.entries(journal).map(([k, v]) => (
                <p key={k}>
                  <b>{k}</b> · {v}
                </p>
              ))}
              <p>
                Topics update as you type. Switching sharing off starts fresh
                context for follow-ups.
              </p>
              {usage && (
                <p>
                  Meal scans, imports and coaching share your allowance.{" "}
                  {usage.reserved} reserved for insights.
                </p>
              )}
            </div>
          )}
          <textarea
            ref={input}
            rows={2}
            aria-label="Message AI Coach"
            placeholder="Ask your coach…"
            maxLength={1200}
            value={draft}
            disabled={!!pending}
            onChange={(e) => {
              write(e.target.value);
              warn("");
            }}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div className="chat-controls">
            <label>
              <input
                type="checkbox"
                checked={share}
                disabled={!!pending}
                onChange={(e) => {
                  allow(e.target.checked);
                  expand(e.target.checked);
                  if (!e.target.checked) setStart(turns.length);
                }}
              />
              Use my journal
            </label>
            <button
              type="button"
              aria-expanded={expanded}
              disabled={!!pending}
              onClick={() => expand(!expanded)}
            >
              Details
              <ChevronDown size={14} />
            </button>
            <button
              className="chat-send"
              aria-label="Send message"
              disabled={!draft.trim() || !!pending || usage?.remaining === 0}
            >
              <ArrowUp size={20} />
            </button>
          </div>
        </form>
        <small>
          <ShieldCheck size={15} />
          {db
            ? "Sending shares your question, recent chat and any selected summary with an external AI service. Refresh to clear chat."
            : "Sample answers only. Nothing is sent. Refresh to clear chat."}
        </small>
      </div>
    </motion.div>
  );
}
