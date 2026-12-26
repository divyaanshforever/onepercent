"use client";
import { useEffect } from "react";
import { motion } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  Check,
  ArrowRight,
  Target,
} from "lucide-react";
import { Data, date, days, due, shift, short } from "../lib/model";

export function WeekStrip({
  d,
  selected,
  today,
  onSelect,
}: {
  d: Data;
  selected: string;
  today: string;
  onSelect: (s: string) => void;
}) {
  const first = shift(selected, -((date(selected).getDay() + 6) % 7)),
    start = d.plans[0].since;
  const prev = shift(selected, -7),
    next = shift(selected, 7);
  return (
    <section className="week-strip" aria-label="Weekly checklist progress">
      <button
        aria-label="Previous week"
        disabled={first <= start}
        onClick={() => onSelect(prev < start ? start : prev)}
      >
        <ChevronLeft size={17} />
      </button>
      {Array.from({ length: 7 }, (_, i) => {
        const s = shift(first, i),
          disabled = s < start || s > today,
          items = disabled ? [] : due(d, s);
        const done = items.filter((a) => a.done).length,
          complete = done > 0 && done === items.length;
        return (
          <button
            key={s}
            className="weekday"
            aria-current={s === selected ? "date" : undefined}
            disabled={disabled}
            onClick={() => onSelect(s)}
            aria-label={
              short(s) +
              (s === today ? ", today" : "") +
              (items.length
                ? ", " + done + " of " + items.length + " complete"
                : "")
            }
          >
            {s === selected && (
              <motion.span
                layoutId="day"
                className="highlight"
                transition={{ type: "spring", stiffness: 440, damping: 37 }}
              />
            )}
            <span className="weekday-text">
              {s === today ? "Today" : days[date(s).getDay()]}
            </span>
            <span className="day-ring">
              <svg viewBox="0 0 40 40" aria-hidden="true">
                <circle cx={20} cy={20} r={17} stroke="var(--line)" />
                {done > 0 && (
                  <motion.circle
                    cx={20}
                    cy={20}
                    r={17}
                    stroke="var(--accent)"
                    transform="rotate(-90 20 20)"
                    pathLength={100}
                    initial={false}
                    animate={{
                      strokeDasharray: (done / items.length) * 100 + " 100",
                    }}
                  />
                )}
              </svg>
              {date(s).getDate()}
              {complete && <Check size={13} />}
            </span>
          </button>
        );
      })}
      <button
        aria-label="Next week"
        disabled={shift(first, 7) > today}
        onClick={() => onSelect(next > today ? today : next)}
      >
        <ChevronRight size={17} />
      </button>
    </section>
  );
}

export function GoalLink({
  kind,
  percent,
  onClick,
}: {
  kind: string;
  percent: number | null;
  onClick: () => void;
}) {
  return (
    <button className="goal-link" onClick={onClick}>
      <span>
        <Target size={16} />
        Your goal
        <ArrowRight size={14} />
      </span>
      <strong>{kind}</strong>
      {percent !== null && (
        <>
          <progress value={percent} max={100} />
          <small>{percent}% of weight change</small>
        </>
      )}
    </button>
  );
}

// Keep keyboard focus and scrolling inside the currently open sheet.
export function useSheetFocus(active: number, menu: boolean) {
  useEffect(() => {
    if (active < 0 && !menu) return;
    const sheet = document.querySelector<HTMLElement>(
      active >= 0 ? "[role=dialog]" : "aside.visible",
    );
    if (!sheet) return;
    const prior = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const controls = () =>
      Array.from(
        sheet.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input:not(:disabled),textarea,select,summary",
        ),
      ).filter((el) => el.getClientRects().length);
    if (!sheet.contains(prior))
      (
        sheet.querySelector<HTMLElement>("input:not([type=file])") ??
        controls()[0]
      )?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const nodes = controls();
      if (e.shiftKey && document.activeElement === nodes[0]) {
        e.preventDefault();
        nodes.at(-1)?.focus();
      } else if (!e.shiftKey && document.activeElement === nodes.at(-1)) {
        e.preventDefault();
        nodes[0]?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      if (prior?.isConnected) prior.focus({ preventScroll: true });
    };
  }, [active, menu]);
}
