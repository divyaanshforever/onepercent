"use client";
import { useEffect, useState, useId } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  animate,
  motion,
  useReducedMotion,
  useMotionValue,
  useTransform,
} from "motion/react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import { metrics } from "../lib/model";
const variants = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold",
  { variants: { variant: { default: "primary", outline: "outline" } } },
);
export function Button({
  asChild = false,
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "default" | "outline";
}) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={twMerge(variants({ variant }), className)} {...props} />
  );
}
export function NumberTicker({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const v = useMotionValue(0),
    display = useTransform(v, (x) => Math.round(x).toLocaleString("en-US"));
  useEffect(() => {
    if (reduce) {
      v.set(value);
      return;
    }
    const a = animate(v, value, { duration: 0.55, ease: "easeOut" });
    return () => a.stop();
  }, [v, value, reduce]);
  return <motion.span>{display}</motion.span>;
}
export function Timer({ until }: { until: number }) {
  const [now, set] = useState(Date.now());
  useEffect(() => {
    let i = setInterval(() => set(Date.now()), 500);
    return () => clearInterval(i);
  }, []);
  return (
    <strong>
      {until > now ? Math.ceil((until - now) / 1000) + "s remaining" : "Ready"}
    </strong>
  );
}
export function Plot({
  rows,
  unit,
  dark = false,
}: {
  rows: [string, number][];
  unit: string;
  dark?: boolean;
}) {
  const reduce = useReducedMotion();
  const gradient = useId().replaceAll(":", "");
  const color = dark ? "#9ad9ff" : "var(--accent)",
    tick = dark ? "#cedfff" : "var(--muted)";
  const fmt = (v: number) =>
    new Date(v).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  if (!rows.length)
    return <div className="empty">Log an entry to start your trend.</div>;
  return (
    <div
      className="plot"
      role="group"
      aria-label={`${unit === "BMI" ? "BMI" : "Weight"} trend, latest ${rows.at(-1)![1]} ${unit} on ${rows.at(-1)![0]}`}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={1}>
        <AreaChart
          data={rows.map(([s, y]) => ({ x: Date.parse(s), y }))}
          margin={{ top: 12, left: 0, right: 18, bottom: 2 }}
        >
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor={color} stopOpacity=".34" />
              <stop offset="1" stopColor={color} stopOpacity=".005" />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke={dark ? "#ffffff24" : "var(--line)"}
            strokeDasharray="4 5"
          />
          <XAxis
            dataKey="x"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={fmt}
            ticks={rows
              .filter(
                (_, i) =>
                  i % Math.max(1, Math.round(rows.length / 8)) === 0 ||
                  i === rows.length - 1,
              )
              .map(([s]) => Date.parse(s))}
            tick={{ fontSize: 11, fill: tick }}
            axisLine={false}
            tickLine={false}
            tickMargin={12}
            minTickGap={25}
            interval="preserveStartEnd"
          />
          <YAxis
            width={36}
            domain={[
              (x: number) => Math.floor(x - 0.1),
              (x: number) => Math.ceil(x + 0.1),
            ]}
            tick={{ fontSize: 11, fill: tick }}
            axisLine={false}
            tickLine={false}
            tickCount={5}
            allowDecimals={false}
          />
          <Tooltip
            labelFormatter={(v) => fmt(Number(v))}
            itemStyle={{ color: "var(--accent)" }}
            contentStyle={{
              borderRadius: 12,
              border: "none",
              color: "var(--ink)",
              backgroundColor: "var(--panel)",
              fontSize: 13,
            }}
            formatter={(v) => [v + " " + unit, "Value"]}
          />
          <Area
            type="monotone"
            dataKey="y"
            fill={"url(#" + gradient + ")"}
            stroke={color}
            strokeWidth={2.8}
            isAnimationActive={!reduce}
            animationDuration={520}
            dot={(p: any) =>
              p.index === rows.length - 1 ? (
                <circle
                  key={p.index}
                  cx={p.cx}
                  cy={p.cy}
                  r={5}
                  fill={color}
                  stroke="white"
                  strokeWidth={2}
                />
              ) : (
                <g key={p.index} />
              )
            }
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Nutrition({
  totals,
  unknown = [],
  targets,
}: {
  totals: number[];
  unknown?: boolean[];
  targets: number[];
}) {
  const reduce = useReducedMotion();
  const pct = (i: number) =>
    targets[i] ? Math.min(100, (totals[i] / targets[i]) * 100) : 0;
  return (
    <div className="nutrition">
      <div className="dial">
        <svg viewBox="0 0 120 120">
          <circle
            cx="60"
            cy="60"
            r="51"
            fill="none"
            stroke="var(--track)"
            strokeWidth="10"
          />
          <motion.circle
            cx="60"
            cy="60"
            r="51"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="10"
            strokeLinecap="round"
            pathLength={100}
            initial={reduce ? false : { strokeDasharray: "0 100" }}
            animate={{ strokeDasharray: pct(0) + " 100" }}
            transition={{ duration: reduce ? 0 : 0.65 }}
            transform="rotate(-90 60 60)"
          />
        </svg>
        <div>
          <b>{unknown[0] ? "—" : <NumberTicker value={totals[0]} />}</b>
          <small>
            {unknown[0]
              ? "kcal unknown"
              : targets[0]
                ? "of " + targets[0].toLocaleString() + " kcal"
                : "kcal logged"}
          </small>
        </div>
      </div>
      <div className="bars">
        {[1, 2, 3, 4].map((i, j) => (
          <div key={i}>
            <div className="row">
              <strong>{metrics[i]}</strong>
              <span>
                {unknown[i]
                  ? "Unknown"
                  : +totals[i].toFixed(1) +
                    (targets[i] ? " / " + targets[i] : "") +
                    "g"}
              </span>
            </div>
            <progress
              max="100"
              value={pct(i)}
              style={
                {
                  "--bar": ["var(--accent)", "#eda958", "#9d91da", "#72b4d4"][
                    j
                  ],
                } as React.CSSProperties
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
}
