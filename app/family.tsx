"use client";
import { useState, useEffect } from "react";
import { db, profileCall } from "../lib/client";
import type { Profile } from "../lib/coach";
type Child = {
  id: string;
  linked: boolean;
  name: string;
  age: number;
  scan: boolean;
};
export function Join() {
  const [msg, set] = useState("");
  return (
    <details>
      <summary>Link a supervised account</summary>
      <label>
        Single-use invitation code
        <input id="claim-code" autoComplete="off" />
      </label>
      <button
        className="outline"
        type="button"
        onClick={async () => {
          try {
            await profileCall("claim", {
              token: (
                document.getElementById("claim-code") as HTMLInputElement
              ).value.trim(),
            });
            location.reload();
          } catch {
            set(
              "Check your invited email and code. Use a new account without a journal.",
            );
          }
        }}
      >
        Link my journal
      </button>
      <p role="status">{msg}</p>
    </details>
  );
}
export function Family({ profile: p }: { profile: Profile }) {
  const [kids, set] = useState<Child[]>([]),
    [notice, say] = useState(""),
    [shared, select] = useState(p.fields || []);
  const load = async () => {
    if (p.family && p.role === "self") set(await profileCall("family"));
  };
  useEffect(() => {
    load().catch(() => say("Family unavailable."));
  }, [p.id]);
  async function act(action: string, args: Record<string, unknown>) {
    say("");
    try {
      const result = await profileCall(action, args);
      if (action === "summary")
        say(
          [
            result.activeDays + " active days",
            result.workouts + " workouts in the last 7 days",
            result.weight,
            result.foods?.join(", "),
          ]
            .filter(Boolean)
            .join(" · "),
        );
      else if (action === "invite")
        say("Single-use code • expires in 24 hours • " + result);
      else say("Saved");
      await load();
    } catch (e: any) {
      say(e.message);
    }
  }
  if (!db) return null;
  return (
    <>
      {p.role === "child" && (
        <button
          className="outline"
          onClick={() => {
            sessionStorage.removeItem("op-dependent");
            location.reload();
          }}
        >
          Return to my journal
        </button>
      )}
      {p.dependent && p.role !== "child" && (
        <section className="stack">
          <h3>Guardian sharing</h3>
          <p>
            {p.role === "teen"
              ? "Your guardian sees active days and workout counts. Extra details stay private unless selected."
              : "Your guardian has no access unless you share again."}
          </p>
          {["summary", "weight", "foods"].map((key, i) =>
            p.role === "teen" && i === 0 ? null : (
              <label key={key} className="inline">
                <input
                  type="checkbox"
                  checked={shared.includes(key)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...shared, key]
                        : shared.filter((x) => x !== key),
                    )
                  }
                />
                {["Activity summary", "Latest weight", "Today’s food names"][i]}
              </label>
            ),
          )}
          <button
            className="outline"
            onClick={() =>
              act("share", {
                fields: shared.length ? [...shared, "summary"] : [],
              })
            }
          >
            Share for 7 days
          </button>
          <button
            onClick={() => {
              select([]);
              act("share", { fields: [] });
            }}
          >
            Revoke optional sharing
          </button>
        </section>
      )}
      {p.family && p.dob && p.role === "self" && (
        <section className="stack">
          <h3>Family</h3>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              act("create", { name: f.get("child"), dob: f.get("birth") });
            }}
          >
            <label>
              Child’s first name
              <input required name="child" />
            </label>
            <label>
              Date of birth
              <input required name="birth" type="date" />
            </label>
            <button className="outline">Create profile</button>
          </form>
          {kids.map((k) => (
            <section key={k.id} className="stack">
              <strong>
                {k.name} · {k.age}
              </strong>
              {k.age < 13 ? (
                <button
                  className="outline"
                  onClick={() => {
                    sessionStorage.setItem("op-dependent", k.id);
                    location.reload();
                  }}
                >
                  Open child journal
                </button>
              ) : (
                <>
                  <button
                    className="outline"
                    onClick={() => act("summary", { id: k.id })}
                  >
                    View weekly activity
                  </button>
                  {k.age < 18 && (
                    <>
                      <label className="inline">
                        <input
                          type="checkbox"
                          checked={k.scan}
                          onChange={(e) =>
                            act("scan", { id: k.id, enabled: e.target.checked })
                          }
                        />
                        Allow external AI meal scans with teen confirmation
                      </label>
                      {!k.linked && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            act("invite", {
                              id: k.id,
                              email: new FormData(e.currentTarget).get("email"),
                            });
                          }}
                        >
                          <label>
                            Teen’s invited email
                            <input type="email" name="email" required />
                          </label>
                          <button className="outline">
                            Create invitation code
                          </button>
                        </form>
                      )}
                    </>
                  )}
                </>
              )}
            </section>
          ))}
        </section>
      )}
      {notice && (
        <p role="status" style={{ overflowWrap: "anywhere" }}>
          {notice}
        </p>
      )}
    </>
  );
}
