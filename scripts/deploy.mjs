import "./preflight.mjs";
import { spawnSync } from "node:child_process";
const vars = [
  "--var",
  "SUPABASE_URL:" + process.env.NEXT_PUBLIC_SUPABASE_URL,
  "--var",
  "SUPABASE_PUBLISHABLE_KEY:" +
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
];
const result = spawnSync(
  "wrangler",
  ["deploy", ...vars, ...process.argv.slice(2)],
  { stdio: "inherit" },
);
process.exitCode = result.status ?? 1;
