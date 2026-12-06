import type { ApiClient } from "../lib/api";
import type { Identity } from "../lib/session";
import { useSessionEvents } from "../lib/useSessionEvents";
import { CATEGORIES, CATEGORY_STYLE } from "../lib/demoApi";
import { CatchMeUp } from "./CatchMeUp";
import { DocumentEditor } from "./DocumentEditor";
import { EventList } from "./EventList";
import { InstructionBox } from "./InstructionBox";
import { RollbackPanel } from "./RollbackPanel";

interface Props {
  client: ApiClient;
  identity: Identity;
  onLeave: () => void;
}

const STATUS_TEXT = {
  connecting: "connecting",
  stream: "live (stream)",
  polling: "polling (stream unavailable)",
} as const;

export function SessionView({ client, identity, onLeave }: Props): JSX.Element {
  const feed = useSessionEvents(client, identity.sessionId);

  return (
    <div className="session">
      <section className="card session-info">
        <div>
          <strong>{identity.displayName}</strong>{" "}
          <span className="muted">
            ({identity.role}, {identity.participantId})
          </span>
        </div>
        <div>
          Session <code>{identity.sessionId}</code> join code{" "}
          <code className="join-code">{identity.joinCode}</code>
        </div>
        <div>
          Feed: <span className={`badge badge-feed-${feed.status}`}>{STATUS_TEXT[feed.status]}</span>
        </div>
        <button type="button" className="secondary" onClick={onLeave}>
          Leave
        </button>
      </section>

      {feed.error !== null && (
        <p className="error" role="alert">
          {feed.error}
        </p>
      )}

      {identity.catchupSummary && (
        <section className="card">
          <h2 className="ws-h">While you were away</h2>
          <JoinCatchup summary={identity.catchupSummary} />
        </section>
      )}

      <CatchMeUp sessionId={identity.sessionId} events={feed.events} />

      <DocumentEditor client={client} identity={identity} />

      <section className="card">
        <h2>Events</h2>
        <EventList events={feed.events} />
      </section>

      <div className="actions">
        <InstructionBox client={client} identity={identity} onSent={() => void feed.refresh()} />
        <RollbackPanel
          client={client}
          identity={identity}
          events={feed.events}
          onRolledBack={() => void feed.refresh()}
        />
      </div>
    </div>
  );
}

/** The catch-up the join call returned ("category: Name: text" lines), grouped by category. */
function JoinCatchup({ summary }: { summary: string }): JSX.Element {
  const lines = summary.split("\n");
  return (
    <div className="ws-cats">
      {CATEGORIES.map((c, ci) => {
        const items = lines.filter((l) => l.startsWith(`${c}: `)).map((l) => l.slice(c.length + 2));
        if (items.length === 0) return null;
        const style = CATEGORY_STYLE[c];
        return (
          <div key={c} className="ws-cat" style={{ ["--cat" as string]: style.color }}>
            <div className="ws-cat-head">
              <span className="ws-glyph">{style.glyph}</span>
              {style.label}
            </div>
            {items.map((text, i) => {
              const [who, ...rest] = text.split(": ");
              return (
                <div key={i} className="ws-claim ws-claim-plain" style={{ animationDelay: `${(ci * 3 + i) * 60}ms` }}>
                  <span className="ws-claim-text">
                    {rest.length ? (
                      <>
                        <strong>{who}</strong> {rest.join(": ")}
                      </>
                    ) : (
                      text
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
