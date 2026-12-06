import { useState } from "react";
import { Header } from "./components/Header";
import { Lobby } from "./components/Lobby";
import { SessionView } from "./components/SessionView";
import { DemoExplorer } from "./components/demo/DemoExplorer";
import { Pipeline } from "./components/demo/Pipeline";
import { ResultsDashboard } from "./components/demo/ResultsDashboard";
import { TryIt } from "./components/demo/TryIt";
import { Workspace } from "./components/workspace/Workspace";
import { getApiClient } from "./lib/api";
import type { Identity } from "./lib/session";

const TABS = [
  { id: "workspace", label: "Team workspace" },
  { id: "session", label: "Live session" },
  { id: "results", label: "Results" },
  { id: "pipeline", label: "Data pipeline" },
  { id: "explorer", label: "Explorer" },
  { id: "tryit", label: "Playground" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function initialTab(): Tab {
  const hash = window.location.hash.replace("#", "");
  return (TABS.find((t) => t.id === hash)?.id ?? "workspace") as Tab;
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
      <main className={tab === "session" ? "" : tab === "workspace" ? "wide full" : "wide"}>
        {tab === "workspace" && <Workspace />}
        {tab === "results" && <ResultsDashboard />}
        {tab === "pipeline" && <Pipeline />}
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
