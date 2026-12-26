"use client";
import { useState, useEffect, useRef } from "react";
import type { Profile } from "../lib/coach";
import {
  db,
  googleAvailable,
  profileCall,
  selectedProfile,
} from "../lib/client";
import { Data, fresh, sample } from "../lib/model";
import Journal from "./journal";
import { ThemeToggle } from "./theme";
import { Brand } from "./brand";
function Auth({ recovery = false }) {
  const [mode, set] = useState(recovery ? "Change password" : "Sign in"),
    [msg, say] = useState("");
  const origin = location.origin;
  const [google, enableGoogle] = useState(false);
  useEffect(() => {
    googleAvailable().then(enableGoogle);
  }, []);
  return (
    <div className="center entrance">
      <div className="gate">
        <ThemeToggle />
        <div className="landscape">
          <Brand />
          <h1>
            Every day
            <br />
            adds up.
          </h1>
          <p>Your meals, training and progress in one private journal.</p>
          <svg viewBox="0 0 440 260" aria-hidden="true">
            <circle cx="321" cy="90" r="56" fill="#f5df99" />
            <path
              d="M0 146 100 98 150 113 208 90 245 110 314 72 380 102 440 87V260H0"
              fill="#adcaff"
            />
            <path
              d="M0 153 85 117 154 150 206 142 268 110 311 133 440 73V260H0"
              fill="#759ff9"
            />
            <path
              d="M0 119 100 160 184 187 311 149 440 158V260H0"
              fill="#4074e4"
            />
            <path
              d="M0 223 120 188 225 203 326 177 440 109V260H0"
              fill="#204eae"
            />
            <path
              d="M0 218 90 232 230 200 311 212 440 165V260H0"
              fill="#112e70"
            />
            <path
              d="M-5 195 68 159 129 166 201 120 267 140 356 71 451 39"
              fill="none"
              stroke="#edf6ff"
              strokeWidth="2"
              strokeDasharray="4 5"
            />
            {[
              [68, 159],
              [129, 166],
              [201, 120],
              [267, 140],
              [356, 71],
            ].map(([x, y]) => (
              <circle
                key={x}
                cx={x}
                cy={y}
                r="5"
                stroke="#fff"
                strokeWidth="2"
                fill="#204ec8"
              />
            ))}
          </svg>
        </div>
        <div className="auth stack">
          <h2>{mode}</h2>
          <p>Use your invited email address.</p>
          {!recovery && google && (
            <button
              className="outline"
              onClick={() =>
                db!.auth
                  .signInWithOAuth({
                    provider: "google",
                    options: { redirectTo: origin },
                  })
                  .then((x) => say(x.error?.message || ""))
              }
            >
              Continue with Google
            </button>
          )}
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                email = String(f.get("email")),
                password = String(f.get("password"));
              say("Working…");
              const a = db!.auth;
              const r = await (recovery
                ? a.updateUser({ password })
                : mode === "Reset password"
                  ? a.resetPasswordForEmail(email, {
                      redirectTo: origin + "/?reset=1",
                    })
                  : mode === "Register"
                    ? a.signUp({
                        email,
                        password,
                        options: { emailRedirectTo: origin },
                      })
                    : a.signInWithPassword({ email, password }));
              if (recovery && !r.error) location.replace("/");
              say(
                r.error?.message === "Database error saving new user"
                  ? "Registration failed. Check that your email has been invited."
                  : r.error?.message || "Check your inbox to continue.",
              );
            }}
          >
            {!recovery && (
              <input
                type="email"
                name="email"
                placeholder="Invited email"
                required
              />
            )}
            {mode !== "Reset password" && (
              <input
                name="password"
                type="password"
                placeholder="Password"
                minLength={8}
                required
              />
            )}
            <button className="primary">{mode}</button>
          </form>
          {!recovery &&
            ["Sign in", "Register", "Reset password"]
              .filter((x) => x !== mode)
              .map((x) => (
                <button
                  key={x}
                  onClick={() => {
                    set(x);
                    say("");
                  }}
                >
                  {x}
                </button>
              ))}
          {msg && <p role="alert">{msg}</p>}
        </div>
      </div>
    </div>
  );
}
export default function Home() {
  const [profile, updateProfile] = useState<Profile>({
    id: "preview",
    dob: null,
    stage: 2,
    role: "self",
    scan: false,
  });
  const [d, set] = useState<Data>(),
    [status, notify] = useState("Loading…"),
    [busy, lock] = useState(false),
    [warn, error] = useState(""),
    rev = useRef(0),
    owner = useRef(""),
    pending = useRef(false);
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!db) {
      if (
        process.env.NODE_ENV === "production" &&
        process.env.NEXT_PUBLIC_PREVIEW !== "true"
      ) {
        notify("Supabase setup required.");
        return;
      }
      updateProfile((p) => ({ ...p, dob: localStorage.getItem("op-dob") }));
      const s = localStorage.getItem("forma-v1");
      set(s ? JSON.parse(s) : sample(zone));
      return;
    }
    let alive = true;
    const { data } = db.auth.onAuthStateChange((event, s) => {
      if (!alive) return;
      if (!s) {
        sessionStorage.removeItem("op-dependent");
        owner.current = "";
        set(undefined);
        notify("auth");
        return;
      }
      if (
        event === "PASSWORD_RECOVERY" ||
        location.search.includes("reset=1")
      ) {
        notify("reset");
        return;
      }
      if (owner.current === s.user.id) return;
      owner.current = s.user.id;
      setTimeout(async () => {
        const { data: allowed } = await db!.rpc("allow_member");
        if (!allowed) {
          notify("Verified invitation required.");
          return;
        }
        try {
          const info: Profile = await profileCall("info", {
            id: selectedProfile(),
          });
          if (info.dependent) sessionStorage.setItem("op-dependent", info.id);
          const { data: row, error: e } = info.dependent
            ? { data: await profileCall("read", { id: info.id }), error: null }
            : await db!
                .from("journals")
                .select("*")
                .eq("owner", info.id)
                .maybeSingle();
          if (!alive || owner.current !== s.user.id) return;
          if (e) throw e;
          updateProfile(info);
          rev.current = row?.revision ?? 0;
          set(row?.body ?? fresh(info.zone || zone));
        } catch (e: any) {
          if (selectedProfile()) {
            sessionStorage.removeItem("op-dependent");
            location.reload();
            return;
          }
          notify(e.message);
        }
      }, 0);
    });
    return () => {
      alive = false;
      owner.current = "";
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!db || !d) return;
    async function sync() {
      if (pending.current || document.hidden) return;
      const info = await profileCall("info", { id: profile.id }).catch(
        () => null,
      );
      if (
        !info ||
        info.role !== profile.role ||
        info.stage !== profile.stage ||
        info.scan !== profile.scan
      ) {
        location.reload();
        return;
      }
      const { data } = profile.dependent
        ? { data: await profileCall("read", { id: profile.id }) }
        : await db!
            .from("journals")
            .select("revision,body")
            .eq("owner", profile.id)
            .gt("revision", rev.current)
            .maybeSingle();
      if (
        data &&
        !pending.current &&
        data.revision > rev.current &&
        owner.current
      ) {
        rev.current = data.revision;
        set(data.body);
      }
    }
    window.addEventListener("focus", sync);
    const interval = profile.dependent ? setInterval(sync, 60000) : undefined;
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", sync);
    };
  }, [d]);
  async function save(body: Data) {
    if (pending.current) return false;
    pending.current = true;
    lock(true);
    error("");
    try {
      if (!db) localStorage.setItem("forma-v1", JSON.stringify(body));
      else if (profile.dependent) {
        rev.current = await profileCall("write", {
          id: profile.id,
          body,
          revision: rev.current,
        });
      } else {
        const r = rev.current;
        const table = db.from("journals");
        const result = await (
          r
            ? table
                .update({ body, revision: r + 1 })
                .eq("owner", profile.id)
                .eq("revision", r)
            : table.insert({ body })
        )
          .select("revision")
          .single();
        if (result.error)
          throw Error(
            "Save failed. Check your connection or reload to get newer changes.",
          );
        rev.current = result.data.revision;
      }
      set(body);
      return true;
    } catch (e: any) {
      error(e.message);
      return false;
    } finally {
      pending.current = false;
      lock(false);
    }
  }
  if (!d)
    return status === "auth" || status === "reset" ? (
      <Auth recovery={status === "reset"} />
    ) : (
      <div className="center stack">
        <Brand />
        {status}
        {db && <button onClick={() => db!.auth.signOut()}>Sign out</button>}
      </div>
    );
  return (
    <>
      {warn && (
        <button className="warning" onClick={() => error("")}>
          {warn} ×
        </button>
      )}
      <Journal
        profile={profile}
        updateProfile={updateProfile}
        d={d}
        save={save}
        busy={busy}
      />
    </>
  );
}
