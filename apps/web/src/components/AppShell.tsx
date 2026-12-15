import type { ReactNode } from "react";
import { API_BASE_URL, USER_ID } from "../lib/config.js";
import type { View } from "../lib/types.js";
import { Button } from "./ui.js";

export function AppShell({
  view,
  onNavigate,
  children,
}: {
  view: View;
  onNavigate: (view: View) => void;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-rs-line/80 bg-rs-bg/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <button
            type="button"
            className="text-left"
            onClick={() => onNavigate({ name: "home" })}
          >
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-rs-accent">
              Career Intelligence
            </p>
            <p className="font-display text-xl font-semibold leading-tight text-rs-ink md:text-2xl">
              Resume Scrutiny
            </p>
          </button>
          <nav className="flex items-center gap-2">
            <Button
              variant={view.name === "home" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => onNavigate({ name: "home" })}
            >
              Library
            </Button>
            <Button
              variant={view.name === "new" ? "primary" : "secondary"}
              size="sm"
              onClick={() => onNavigate({ name: "new" })}
            >
              New scrutiny
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        {children}
      </main>

      <footer className="border-t border-rs-line/60 px-4 py-4 text-center text-xs text-rs-muted md:px-6">
        API {API_BASE_URL} · user {USER_ID} · Agents 0–8 diagnostic scoring
      </footer>
    </div>
  );
}
