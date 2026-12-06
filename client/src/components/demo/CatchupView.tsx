import { CATEGORIES, CATEGORY_STYLE, type Catchup } from "../../lib/demoApi";

interface Props {
  catchup: Catchup;
  /** event_id -> 1-based position in the transcript, shown on the citation chip. */
  position: Record<string, number>;
  /** event_id -> event text, shown as the chip tooltip. */
  eventText?: Record<string, string>;
  onCite?: (eventId: string) => void;
}

/** Structured catch-up: one section per status category, every claim with its citations. */
export function CatchupView({ catchup, position, eventText, onCite }: Props): JSX.Element {
  const sections = CATEGORIES.filter((c) => (catchup[c] ?? []).length > 0);
  if (sections.length === 0) {
    return <p className="muted">No claims.</p>;
  }
  return (
    <div className="ws-cats catchup">
      {sections.map((category, ci) => {
        const style = CATEGORY_STYLE[category];
        return (
          <div key={category} className="ws-cat" style={{ ["--cat" as string]: style.color }}>
            <div className="ws-cat-head">
              <span className="ws-glyph">{style.glyph}</span>
              {style.label}
            </div>
            {(catchup[category] ?? []).map((claim, i) => (
              <div key={i} className="ws-claim ws-claim-cite" style={{ animationDelay: `${(ci * 3 + i) * 50}ms` }}>
                <span className="ws-claim-text">{claim.text}</span>
                <span>
                  {claim.source_event_ids.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`cite ${position[id] === undefined ? "cite-bad" : ""}`}
                      title={eventText?.[id] ?? (position[id] === undefined ? "Not an event in this session" : id)}
                      onClick={() => onCite?.(id)}
                    >
                      {position[id] === undefined ? `? ${id}` : `#${position[id]}`}
                    </button>
                  ))}
                </span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
