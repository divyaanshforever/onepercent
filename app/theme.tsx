"use client";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle({ label = false }: { label?: boolean }) {
  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("onepercent-theme", next);
    } catch {
      /* Session-only theme when storage is blocked. */
    }
  }
  return (
    <button
      type="button"
      onClick={toggle}
      className={label ? "theme-toggle side" : "theme-toggle compact"}
    >
      <span className="to-dark">
        <Moon size={19} />
        <span className={label ? "" : "sr-only"}>Dark mode</span>
      </span>
      <span className="to-light">
        <Sun size={19} />
        <span className={label ? "" : "sr-only"}>Light mode</span>
      </span>
    </button>
  );
}
