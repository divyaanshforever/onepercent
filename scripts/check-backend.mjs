import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
process.loadEnvFile(".env.production.local");
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
const response = await fetch(
  process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/settings",
  { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } },
);
assert(
  response.ok,
  "Cannot confirm Supabase Auth service. HTTP " + response.status,
);
const settings = await response.json();
console.log(
  "Login methods currently enabled:",
  Object.keys(settings.external).filter((k) => settings.external[k]),
);
for (const table of ["journals", "ai_usage", "invites"]) {
  const { data, error } = await db.from(table).select("*").limit(1);
  if (error?.code !== "42501") assert.deepEqual(data, [], error?.message);
  console.log("No anonymous records exposed:", table);
}
