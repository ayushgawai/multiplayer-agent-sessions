"""Draft M4 decomposition and routing contract for product-session evaluation."""

from collections import deque
from typing import Literal, Self

from pydantic import Field, model_validator

from eval.contracts._session import (
    NonBlank,
    Participant,
    SessionExample,
    StrictRecord,
    require_matching_example,
)


class M4Input(SessionExample):
    schema_version: Literal["m4-input-v1"] = "m4-input-v1"
    goal: NonBlank
    roster: list[Participant] = Field(min_length=1)
    tool_availability: list[NonBlank]

    @model_validator(mode="after")
    def validate_availability(self) -> Self:
        if len({person.participant_id for person in self.roster}) != len(self.roster):
            raise ValueError("roster IDs must be unique")
        if len(set(self.tool_availability)) != len(self.tool_availability):
            raise ValueError("available tool IDs must be unique")
        return self


class RoutingNode(StrictRecord):
    node_id: NonBlank
    task: NonBlank
    required_tools: list[NonBlank] = Field(default_factory=list)


class Dependency(StrictRecord):
    prerequisite_id: NonBlank
    dependent_id: NonBlank


class RoutingPlan(StrictRecord):
    nodes: list[RoutingNode] = Field(min_length=1)
    edges: list[Dependency]

    @model_validator(mode="after")
    def validate_dag(self) -> Self:
        node_ids = {node.node_id for node in self.nodes}
        if len(node_ids) != len(self.nodes):
            raise ValueError("plan node IDs must be unique")
        successors: dict[str, set[str]] = {node_id: set() for node_id in node_ids}
        incoming = dict.fromkeys(node_ids, 0)
        for edge in self.edges:
            source, target = edge.prerequisite_id, edge.dependent_id
            if source not in node_ids or target not in node_ids:
                raise ValueError("dependency references an unknown node")
            if target in successors[source]:
                raise ValueError("dependencies must be unique")
            successors[source].add(target)
            incoming[target] += 1

        ready = deque(node_id for node_id, degree in incoming.items() if degree == 0)
        visited = 0
        while ready:
            visited += 1
            for target in successors[ready.popleft()]:
                incoming[target] -= 1
                if incoming[target] == 0:
                    ready.append(target)
        if visited != len(node_ids):
            raise ValueError("plan must be acyclic")
        return self


class ReferenceAssignment(StrictRecord):
    node_id: NonBlank
    assignee_id: NonBlank


class PredictedAssignment(ReferenceAssignment):
    confidence: float = Field(ge=0, le=1)


class M4Output(StrictRecord):
    schema_version: Literal["m4-output-v1"] = "m4-output-v1"
    example_id: NonBlank
    dag: RoutingPlan
    assignments: list[PredictedAssignment]


class M4Reference(StrictRecord):
    schema_version: Literal["m4-reference-v1"] = "m4-reference-v1"
    example_id: NonBlank
    gold_dag: RoutingPlan
    gold_assignments: list[ReferenceAssignment]


def _validate_routing(
    model_input: M4Input,
    plan: RoutingPlan,
    assignments: list[PredictedAssignment] | list[ReferenceAssignment],
) -> None:
    assigned_ids = {assignment.node_id for assignment in assignments}
    if len(assigned_ids) != len(assignments) or assigned_ids != {
        node.node_id for node in plan.nodes
    }:
        raise ValueError("assign each plan node exactly once")
    roster_ids = {person.participant_id for person in model_input.roster}
    if any(assignment.assignee_id not in roster_ids for assignment in assignments):
        raise ValueError("assignees must belong to the roster")
    tools = set(model_input.tool_availability)
    if any(not tools.issuperset(node.required_tools) for node in plan.nodes):
        raise ValueError("plan requires an unavailable tool")


def validate_m4_pair(model_input: M4Input, model_output: M4Output) -> None:
    require_matching_example(model_input, model_output.example_id)
    _validate_routing(model_input, model_output.dag, model_output.assignments)


def validate_m4_reference(model_input: M4Input, reference: M4Reference) -> None:
    require_matching_example(model_input, reference.example_id)
    _validate_routing(model_input, reference.gold_dag, reference.gold_assignments)
