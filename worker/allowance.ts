import type { DurableObjectState } from "@cloudflare/workers-types";

type Insight = "daily" | "week";
type Hold = { until: number; insight?: Insight };
type Ledger = {
  date: string;
  used: number;
  failures: number;
  holds: Record<string, Hold>;
  cache: Partial<Record<Insight, { until: number; text: string }>>;
};
type Operation =
  | { reserve: string; automatic: boolean }
  | { finish: string; ok: boolean; text?: string };

function localDate(zone: string) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return (time: number) => {
    const fields = Object.fromEntries(
      fmt.formatToParts(time).map(({ type, value }) => [type, value]),
    );
    return [fields.year, fields.month, fields.day].join("-");
  };
}

// Find the next local date boundary even across daylight saving changes.
function boundary(
  date: string,
  format: (time: number) => string,
  weekly: boolean,
) {
  const day = new Date(date + "T00:00:00Z").getUTCDay() || 7;
  const days = weekly ? 8 - day : 1;
  const target = Date.parse(date + "T00:00:00Z") + days * 86400000;
  const label = new Date(target).toISOString().slice(0, 10);
  let lo = target - 86400000,
    hi = target + 86400000;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (format(mid) < label) lo = mid;
    else hi = mid;
  }
  return hi;
}

export function update(
  previous: Ledger | undefined,
  op: Operation,
  zone: string,
  now: number,
) {
  const format = localDate(zone);
  const date = format(now);
  const ledger: Ledger =
    previous?.date === date
      ? previous
      : { date, used: 0, failures: 0, holds: {}, cache: previous?.cache ?? {} };
  const { cache, holds } = ledger;
  for (const key of ["daily", "week"] as const)
    if ((cache[key]?.until ?? 0) <= now) delete cache[key];
  for (const [id, h] of Object.entries(holds)) {
    if (h.until <= now) {
      delete holds[id];
      ledger.failures++;
    }
  }
  const result = (status: number, body: object = {}) => ({
    ledger,
    status,
    body,
  });
  if ("finish" in op) {
    const hold = holds[op.finish];
    if (!hold) return result(409);
    delete holds[op.finish];
    if (!op.ok) {
      ledger.failures++;
      return result(200);
    }
    ledger.used++;
    if (hold.insight && op.text)
      cache[hold.insight] = {
        text: op.text,
        until: boundary(date, format, hold.insight === "week"),
      };
    return result(200);
  }
  const insight =
    op.reserve === "daily" || op.reserve === "week" ? op.reserve : undefined;
  if (insight && cache[insight])
    return result(200, { text: cache[insight].text });
  const pending = Object.values(holds);
  if (insight && pending.some((h) => h.insight === insight)) return result(409);
  // A pending insight already occupies its own slot. Unused weekly capacity
  // returns to interactive use on subsequent days of the same week.
  const reserved = op.automatic
    ? (["daily", "week"] as const).filter(
        (k) =>
          k !== insight && !cache[k] && !pending.some((h) => h.insight === k),
      ).length
    : 0;
  const remaining = Math.max(
    0,
    Math.min(20, 25 - ledger.failures) -
      ledger.used -
      pending.length -
      reserved,
  );
  if (op.reserve === "usage") return result(200, { remaining, reserved });
  if (!remaining) return result(429);
  const id = crypto.randomUUID();
  holds[id] = { until: now + 60000, insight };
  return result(200, { id });
}

// One private object per verified profile. Inference never holds this lock.
export class Allowance {
  private state: DurableObjectState;
  constructor(state: DurableObjectState) {
    this.state = state;
  }
  async fetch(request: Request) {
    const { zone, op } = (await request.json()) as {
      zone: string;
      op: Operation;
    };
    return this.state.blockConcurrencyWhile(async () => {
      const store = this.state.storage;
      const { ledger, status, body } = update(
        await store.get<Ledger>("ledger"),
        op,
        zone,
        Date.now(),
      );
      if (!("reserve" in op && op.reserve === "usage"))
        await store.put("ledger", ledger);
      const next = Math.min(...Object.values(ledger.cache).map((v) => v.until));
      if (Number.isFinite(next)) await store.setAlarm(next);
      return Response.json(body, { status });
    });
  }
  async alarm() {
    const store = this.state.storage;
    const ledger = await store.get<Ledger>("ledger");
    if (!ledger) return;
    for (const key of ["daily", "week"] as const)
      if ((ledger.cache[key]?.until ?? 0) <= Date.now())
        delete ledger.cache[key];
    await store.put("ledger", ledger);
    const next = Math.min(...Object.values(ledger.cache).map((v) => v.until));
    if (Number.isFinite(next)) await store.setAlarm(next);
  }
}
