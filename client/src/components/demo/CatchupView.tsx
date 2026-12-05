import { CATEGORIES, CATEGORY_LABEL, type Catchup } from "../../lib/demoApi";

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
    <div className="catchup">
      {sections.map((category) => (
        <div key={category} className={`catchup-section cat-${category}`}>
          <div className="catchup-heading">{CATEGORY_LABEL[category]}</div>
          <ul>
            {(catchup[category] ?? []).map((claim, i) => (
              <li key={i}>
                <span className="claim-text">{claim.text}</span>{" "}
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
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
