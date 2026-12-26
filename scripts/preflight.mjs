import { existsSync } from "node:fs";
for (const file of [
  ".env.production.local",
  ".env.local",
  ".env.production",
  ".env",
])
  if (existsSync(file)) process.loadEnvFile(file);
if (
  !/^https:\/\/[^/]+\/?$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL || "") ||
  !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith(
    "sb_publishable_",
  ) ||
  process.env.NEXT_PUBLIC_PREVIEW === "true"
) {
  console.error(
    "Deployment stopped. Set the HTTPS Supabase URL and publishable key in .env.production.local and disable preview. See README.md.",
  );
  process.exit(1);
}
