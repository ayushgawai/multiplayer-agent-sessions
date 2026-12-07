from pathlib import Path
from typing import Any, get_args

import pytest
import yaml
from pydantic import ValidationError

from eval.contracts.m2 import (
    M2Input,
    M2Output,
    M2Reference,
    validate_m2_pair,
    validate_m2_reference,
)
from eval.contracts.m3 import (
    M3Input,
    M3Output,
    M3Reference,
    M3Resolution,
    validate_m3_pair,
    validate_m3_reference,
)
from eval.contracts.m4 import (
    M4Input,
    M4Output,
    M4Reference,
    validate_m4_pair,
    validate_m4_reference,
)

IDS = {"example_id": "e1", "session_id": "s1"}
HUMAN = {"participant_id": "p1", "kind": "human", "role": "reviewer"}
AGENT = {"participant_id": "a1", "kind": "agent"}
INSTRUCTION = {
    "event_id": "e3",
    "sequence": 3,
    "text": "Check the draft",
    "actor_id": "p1",
}


def test_m2_accepts_shared_and_roster_target() -> None:
    example = M2Input.model_validate(
        {
            **IDS,
            "instruction": INSTRUCTION,
            "event_window": [
                {"event_id": "e1", "sequence": 1, "text": "Draft ready", "actor_id": "a1"},
                {"event_id": "e2", "sequence": 2, "text": "Thanks", "actor_id": "p1"},
            ],
            "roster": [HUMAN, AGENT],
        }
    )
    prediction = M2Output(example_id="e1", addressee_id="a1", confidence=0.9)
    validate_m2_pair(example, prediction)
    validate_m2_pair(
        example, M2Output(example_id="e1", addressee_id="shared", confidence=0.0)
    )
    validate_m2_reference(example, M2Reference(example_id="e1", gold_actor="a1"))
    validate_m2_reference(example, M2Reference(example_id="e1", gold_actor="shared"))
    with pytest.raises(ValueError, match="roster participant"):
        validate_m2_pair(
            example, M2Output(example_id="e1", addressee_id="other", confidence=0.5)
        )
    with pytest.raises(ValueError, match="roster participant"):
        validate_m2_reference(
            example, M2Reference(example_id="e1", gold_actor="other")
        )
    with pytest.raises(ValueError, match="example_id"):
        validate_m2_pair(
            example, M2Output(example_id="different", addressee_id="shared", confidence=1.0)
        )
    with pytest.raises(ValueError, match="example_id"):
        validate_m2_reference(
            example, M2Reference(example_id="different", gold_actor="shared")
        )
    with pytest.raises(ValidationError, match="gold_actor"):
        M2Output.model_validate({**prediction.model_dump(), "gold_actor": "a1"})


@pytest.mark.parametrize(
    ("overrides", "message"),
    [
        ({"roster": [HUMAN, HUMAN]}, "roster IDs"),
        ({"roster": [{**HUMAN, "participant_id": "shared"}]}, "roster IDs"),
        ({"event_window": [INSTRUCTION]}, "precede the instruction"),
        (
            {
                "event_window": [
                    {**INSTRUCTION, "event_id": "e2", "sequence": 2},
                    {**INSTRUCTION, "event_id": "e1", "sequence": 1},
                ]
            },
            "event_window must be ordered",
        ),
        (
            {"event_window": [{**INSTRUCTION, "sequence": 2}]},
            "event IDs must be unique",
        ),
        (
            {"instruction": {**INSTRUCTION, "actor_id": "absent"}},
            "missing from the roster",
        ),
    ],
)
def test_m2_rejects_inconsistent_context(
    overrides: dict[str, Any], message: str
) -> None:
    with pytest.raises(ValidationError, match=message):
        M2Input.model_validate(
            {
                **IDS,
                "instruction": INSTRUCTION,
                "event_window": [],
                "roster": [HUMAN],
                **overrides,
            }
        )


def test_m3_matches_canonical_labels_and_handles_unknown_harm() -> None:
    example = M3Input.model_validate(
        {
            **IDS,
            "instr_a": {"event_id": "ea", "text": "Keep it", "actor": HUMAN},
            "instr_b": {"event_id": "eb", "text": "Remove it", "actor": AGENT},
            "gap_seconds": 1.5,
        }
    )
    resolutions: tuple[M3Resolution, ...] = ("accept_a", "accept_b", "merge_both", "escalate")
    assert get_args(M3Resolution) == resolutions
    for resolution in resolutions:
        validate_m3_pair(
            example, M3Output(example_id="e1", resolution=resolution, confidence=0.8)
        )
        validate_m3_reference(
            example, M3Reference(example_id="e1", gold_resolution=resolution)
        )
    with pytest.raises(ValidationError, match="resolution"):
        M3Output.model_validate(
            {"example_id": "e1", "resolution": "escalate_human", "confidence": 0.8}
        )
    with pytest.raises(ValidationError, match="distinct events"):
        M3Input.model_validate(
            {**example.model_dump(), "instr_b": example.instr_a.model_dump()}
        )
    assert (
        M3Reference(example_id="e1", gold_resolution="escalate").harmful_resolutions
        is None
    )
    assert (
        M3Reference(
            example_id="e1", gold_resolution="accept_a", harmful_resolutions=[]
        ).harmful_resolutions
        == []
    )
    with pytest.raises(ValidationError, match="also be marked harmful"):
        M3Reference(
            example_id="e1",
            gold_resolution="merge_both",
            harmful_resolutions=["merge_both"],
        )
    with pytest.raises(ValueError, match="example_id"):
        validate_m3_reference(
            example, M3Reference(example_id="other", gold_resolution="escalate")
        )
    with pytest.raises(ValueError, match="example_id"):
        validate_m3_pair(
            example, M3Output(example_id="other", resolution="escalate", confidence=0.8)
        )
    with pytest.raises(ValidationError, match="harmful_resolutions"):
        M3Output.model_validate(
            {
                "example_id": "e1",
                "resolution": "escalate",
                "confidence": 0.8,
                "harmful_resolutions": ["accept_b"],
            }
        )


@pytest.mark.parametrize("confidence", [-0.1, 1.1, float("nan"), True, "0.5"])
def test_predictions_require_bounded_numeric_confidence(confidence: object) -> None:
    with pytest.raises(ValidationError, match="confidence"):
        M2Output.model_validate(
            {"example_id": "e1", "addressee_id": "shared", "confidence": confidence}
        )


def test_m2_rejects_blank_identifiers_and_wrong_schema_version() -> None:
    output = {"example_id": "e1", "addressee_id": "shared", "confidence": 1.0}
    with pytest.raises(ValidationError, match="addressee_id"):
        M2Output.model_validate({**output, "addressee_id": "  "})
    with pytest.raises(ValidationError, match="schema_version"):
        M2Output.model_validate({**output, "schema_version": "m3-output-v1"})


def test_m3_configs_use_expected_evaluation_metrics() -> None:
    configs = Path(__file__).resolve().parents[1] / "configs"
    for suffix in "abcd":
        config = yaml.safe_load(
            (configs / f"m3-{suffix}.yaml").read_text(encoding="utf-8")
        )
        assert config["primary_metric"] == "macro_f1"
        assert {
            "macro_f1",
            "escalation_precision",
            "escalation_recall",
            "harmful_merge_rate",
        } <= set(config["metrics"])


NODES = [
    {"node_id": "draft", "task": "Draft the notes", "required_tools": ["editor"]},
    {"node_id": "review", "task": "Review the notes"},
]
EDGE = {"prerequisite_id": "draft", "dependent_id": "review"}
ASSIGNMENTS = [
    {"node_id": "draft", "assignee_id": "a1", "confidence": 0.8},
    {"node_id": "review", "assignee_id": "p1", "confidence": 0.9},
]


def m4_input(tools: list[str]) -> M4Input:
    return M4Input.model_validate(
        {
            **IDS,
            "goal": "Publish notes",
            "roster": [HUMAN, AGENT],
            "tool_availability": tools,
        }
    )


@pytest.mark.parametrize("edges", [[], [EDGE]])
def test_m4_accepts_parallel_and_dependent_tasks(edges: list[dict[str, str]]) -> None:
    example = m4_input(["editor"])
    plan = {"nodes": NODES, "edges": edges}
    prediction = M4Output.model_validate(
        {"example_id": "e1", "dag": plan, "assignments": ASSIGNMENTS}
    )
    validate_m4_pair(example, prediction)
    reference = M4Reference.model_validate(
        {
            "example_id": "e1",
            "gold_dag": plan,
            "gold_assignments": [
                {key: value for key, value in assignment.items() if key != "confidence"}
                for assignment in ASSIGNMENTS
            ],
        }
    )
    validate_m4_reference(example, reference)


@pytest.mark.parametrize(
    ("edges", "message"),
    [
        ([EDGE, {"prerequisite_id": "review", "dependent_id": "draft"}], "acyclic"),
        ([{"prerequisite_id": "draft", "dependent_id": "draft"}], "acyclic"),
        ([{"prerequisite_id": "draft", "dependent_id": "missing"}], "unknown node"),
        ([EDGE, EDGE], "dependencies must be unique"),
    ],
)
def test_m4_rejects_invalid_dependencies(
    edges: list[dict[str, str]], message: str
) -> None:
    with pytest.raises(ValidationError, match=message):
        M4Output.model_validate(
            {
                "example_id": "e1",
                "dag": {"nodes": NODES, "edges": edges},
                "assignments": ASSIGNMENTS,
            }
        )


@pytest.mark.parametrize(
    ("assignments", "tools", "message"),
    [
        (ASSIGNMENTS[:1], ["editor"], "exactly once"),
        ([ASSIGNMENTS[0]] * 2, ["editor"], "exactly once"),
        (
            [{**ASSIGNMENTS[0], "assignee_id": "missing"}, ASSIGNMENTS[1]],
            ["editor"],
            "roster",
        ),
        (ASSIGNMENTS, [], "unavailable tool"),
    ],
)
def test_m4_rejects_invalid_routing(
    assignments: list[dict[str, Any]], tools: list[str], message: str
) -> None:
    prediction = M4Output.model_validate(
        {
            "example_id": "e1",
            "dag": {"nodes": NODES, "edges": [EDGE]},
            "assignments": assignments,
        }
    )
    with pytest.raises(ValueError, match=message):
        validate_m4_pair(m4_input(tools), prediction)


def test_m4_reference_also_requires_assignments_for_every_node() -> None:
    reference = M4Reference.model_validate(
        {
            "example_id": "e1",
            "gold_dag": {"nodes": NODES, "edges": []},
            "gold_assignments": [],
        }
    )
    with pytest.raises(ValueError, match="exactly once"):
        validate_m4_reference(m4_input(["editor"]), reference)
