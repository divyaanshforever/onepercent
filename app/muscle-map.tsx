import type { Session } from "../lib/model";
import { engagement } from "../lib/engagement";
import { Activity } from "lucide-react";

// Paths describe one half of each figure, mirrored along its center line.
const shared = {
  Forearms: "M34 82 Q44 81 45 91 L51 117 45 119 Q33 100 34 82Z",
  "Side delts": "M30 35 Q43 38 39 60 L34 54Z",
};
const front = {
  ...shared,
  "Front delts": "M16 33 Q34 27 38 54 L28 48Z",
  Chest: "M1 39 Q16 30 28 48 L23 58 Q10 64 1 57Z",
  Biceps: "M29 51 Q42 57 41 79 L35 82 Q25 69 29 51Z",
  Abs: "M1 61 L10 62 9 72 1 72Z M1 74 L9 74 9 84 1 84Z M1 86 L9 86 7 98 1 108Z",
  Obliques: "M12 62 L23 59 19 80 22 93 11 87Z",
  "Hip flexors": "M11 90 L23 96 25 109 7 101Z",
  Quads: "M10 105 L25 112 Q30 126 21 155 L17 146 Q11 159 8 150 L6 127Z",
  Adductors: "M1 111 L9 105 5 133Z",
  Calves: "M9 165 L15 165 15 193 12 190Z M20 163 Q27 172 20 195Z",
};
const back = {
  ...shared,
  Traps: "M1 22 L8 22 Q8 30 25 34 L12 40 1 55Z",
  "Rear delts": "M18 37 Q35 29 37 54 L26 50Z",
  "Upper back": "M2 58 L15 39 26 52 10 65Z",
  Triceps: "M28 52 Q42 57 41 79 L34 82 Q26 69 28 52Z",
  Lats: "M4 61 L11 67 25 55 19 79 9 87Z",
  "Lower back": "M2 64 L8 89 18 83 20 94 2 99Z",
  Glutes: "M1 101 Q24 87 25 114 L21 121 Q6 125 1 116Z",
  Hamstrings: "M4 121 Q16 126 25 120 L21 155 16 148 10 156Z",
  Calves: "M10 160 L20 160 Q28 178 17 189 L15 181 12 188 Q4 174 10 160Z",
};
const outline =
  "M0 2 Q12 2 10 16 L7 24 Q9 30 30 34 Q40 36 40 57 L42 79 Q48 87 52 115 L56 125 54 136 48 132 45 120 33 94 31 82 25 65 20 81 Q29 110 27 130 L22 157 Q27 174 22 187 L20 207 25 215 10 215 12 202 7 175 8 158 0 116Z";
const colors = ["var(--line)", "#93c5fd", "#4189f6", "#204bce"];
export function MuscleMap({
  workout,
  resting,
}: {
  workout?: Session;
  resting?: boolean;
}) {
  const scores = engagement(workout);
  const rows = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const shade = (n: number) => colors[n >= 6 ? 3 : n >= 3 ? 2 : n > 0 ? 1 : 0];
  return (
    <section className="card stack muscle-map">
      <h3>
        <Activity />
        Muscles trained
      </h3>
      <div className="anatomy">
        <svg
          viewBox="0 0 256 237"
          role="img"
          aria-label={
            rows.length
              ? rows.map(([name, n]) => name + " " + n).join(", ")
              : "No sets logged"
          }
        >
          {[front, back].map((paths, i) => (
            <g key={i} transform={`translate(${64 + 128 * i},0)`}>
              {[-1, 1].map((side) => (
                <g key={side} transform={`scale(${side},1)`}>
                  <path d={outline} fill="var(--line)" />
                  {Object.entries(paths).map(([name, path]) => (
                    <path
                      key={name}
                      d={path}
                      stroke="var(--panel)"
                      strokeWidth="1"
                      strokeLinejoin="round"
                      fill={shade(scores[name])}
                    >
                      <title>
                        {name} · {scores[name] || 0}
                      </title>
                    </path>
                  ))}
                </g>
              ))}
              <text
                y="232"
                textAnchor="middle"
                fontSize="11"
                fill="var(--muted)"
              >
                {i ? "Back" : "Front"}
              </text>
            </g>
          ))}
        </svg>
        <div className="muscle-list">
          {rows.length ? (
            rows.map(([name, n]) => (
              <div key={name}>
                <i style={{ background: shade(n) }} />
                {name}
                <b>{n}</b>
              </div>
            ))
          ) : (
            <small>
              {resting ? "Rest day" : "Log a set to highlight muscles."}
            </small>
          )}
        </div>
      </div>
      <small>
        Set equivalents · 1 per primary region, ½ per supporting region. Darker
        blue means more work. Estimates exclude unmapped stabilizers.
      </small>
    </section>
  );
}
