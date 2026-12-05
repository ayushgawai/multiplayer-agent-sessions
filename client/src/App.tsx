import { useState } from "react";
import { Header } from "./components/Header";
import { Lobby } from "./components/Lobby";
import { SessionView } from "./components/SessionView";
import { DemoExplorer } from "./components/demo/DemoExplorer";
import { ResultsDashboard } from "./components/demo/ResultsDashboard";
import { TryIt } from "./components/demo/TryIt";
import { getApiClient } from "./lib/api";
import type { Identity } from "./lib/session";

const TABS = [
  { id: "results", label: "Results vs baselines" },
  { id: "explorer", label: "Catch-up explorer" },
  { id: "tryit", label: "Try it live" },
  { id: "session", label: "Live session" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function initialTab(): Tab {
  const hash = window.location.hash.replace("#", "");
  return (TABS.find((t) => t.id === hash)?.id ?? "results") as Tab;
}

export function App(): JSX.Element {
  const client = getApiClient();
  // Identity is kept in memory only. A reload means joining again.
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab);

  const select = (t: Tab): void => {
    setTab(t);
    window.location.hash = t;
  };

  return (
    <>
      <Header client={client} />
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={t.id === tab ? "active" : ""} onClick={() => select(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      <main className={tab === "session" ? "" : "wide"}>
        {tab === "results" && <ResultsDashboard />}
        {tab === "explorer" && <DemoExplorer />}
        {tab === "tryit" && <TryIt />}
        {tab === "session" &&
          (identity === null ? (
            <Lobby client={client} onJoined={setIdentity} />
          ) : (
            <SessionView client={client} identity={identity} onLeave={() => setIdentity(null)} />
          ))}
      </main>
    </>
  );
}
