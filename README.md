# Multiplayer Agent Sessions

DATA 298A · Section 21 · Team 4 · Topic 4

Shared live sessions where humans and agents edit one workspace with concurrent edits, hand-off, interruption, and rollback. The platform hosts four task models. A published MAST baseline is reproduced separately for comparison.

## Team

| Member | Primary area |
|--------|----------------|
| Ayush Gawai | Session service, serving, deployment, M1 catch-up summarizer, integration |
| Manav | Client, CRDT, M3 merge arbitration |
| Naman Chheda | Data, annotation, M2 intent attribution, reports |
| Shriram | Agent runtime, tests, M4 decompose and route |
| Pramod | Evaluation harness, MAST baseline, protocol |

## Links

- Repository: https://github.com/ayushgawai/multiplayer-agent-sessions
- Linear: https://linear.app/data-298a-team-4/team/DAT
- Build specification: [docs/build-plan.html](docs/build-plan.html)
- **Team context (read after every pull):** [CONTEXT.md](CONTEXT.md)

## Demo (Model 1 catch-up, end to end)

```bash
scripts/demo.sh                       # serving, session service, CRDT server, client, seeded session
python scripts/demo_cli.py --live     # terminal-only version
```

Open http://localhost:5173. The team workspace replays a day as a GitHub-style network graph (one
branch per session, also pushed as the scripted branch `demo/team-day`) and lets a late joiner get
a live, cited catch-up. The other tabs are the live session, results vs baselines, an
explorer over held-out test meetings, and a playground. Talk track and
caveats: [docs/demo/DEMO_GUIDE.md](docs/demo/DEMO_GUIDE.md).

## Run locally

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cd session-service && uvicorn app.main:app --reload --port 8000
cd serving && uvicorn serve:app --reload --port 8001
```

Defaults to in-memory SQLite. For Postgres + Redis (Compose):

```bash
export DATABASE_URL=postgresql+psycopg://mas:mas@localhost:5432/mas
export REDIS_URL=redis://localhost:6379/0
cd session-service && alembic upgrade head && uvicorn app.main:app --reload --port 8000
```

- Session service health: `GET http://localhost:8000/healthz`
- Serving health: `GET http://localhost:8001/healthz`
- OpenAPI: `session-service/openapi.json`

```bash
cd session-service && PYTHONPATH=. python scripts/export_openapi.py
docker compose -f infra/docker-compose.yml up --build
```

## Tests

```bash
cd session-service && pytest -q
cd serving && pytest -q
PYTHONPATH=. python models/common/check_checkpointing.py
```

## Repository layout

Package ownership is exclusive. Interaction across packages is a network call or a committed file format. See `docs/build-plan.html`.
