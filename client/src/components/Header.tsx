import { useEffect, useState } from "react";
import type { ApiClient } from "../lib/api";

type Health = { state: "checking" } | { state: "ok"; version: string } | { state: "down" };

const POLL_MS = 10000;

export function Header({ client }: { client: ApiClient }): JSX.Element {
  const [health, setHealth] = useState<Health>({ state: "checking" });

  useEffect(() => {
    let cancelled = false;
    const check = (): void => {
      client
        .healthz()
        .then((res) => {
          if (!cancelled) {
            setHealth({ state: "ok", version: res.version });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setHealth({ state: "down" });
          }
        });
    };
    check();
    const timer = setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [client]);

  const healthText = health.state === "ok" ? "Connected" : health.state === "down" ? "Session service offline" : "Connecting";

  return (
    <header className="app-header">
      <h1>Multiplayer Agent Sessions</h1>
      <div className="header-meta">
        {client.mode === "mock" && <span className="badge badge-mock">Mock data</span>}
        <span className={`health health-${health.state}`} title={health.state === "ok" ? `${client.label}, v${health.version}` : client.label}>
          {healthText}
        </span>
      </div>
    </header>
  );
}
