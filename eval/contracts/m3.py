"""Draft M3 conflict arbitration contract for product-session evaluation."""

from typing import Literal, Self

from pydantic import Field, model_validator

from eval.contracts._session import (
    NonBlank,
    Participant,
    SessionExample,
    StrictRecord,
    require_matching_example,
)

M3Resolution = Literal["accept_a", "accept_b", "merge_both", "escalate"]
AutomaticResolution = Literal["accept_a", "accept_b", "merge_both"]


class ConflictInstruction(StrictRecord):
    event_id: NonBlank
    text: NonBlank
    actor: Participant


class M3Input(SessionExample):
    schema_version: Literal["m3-input-v1"] = "m3-input-v1"
    instr_a: ConflictInstruction
    instr_b: ConflictInstruction
    gap_seconds: float = Field(ge=0)
    doc_context: NonBlank | None = None

    @model_validator(mode="after")
    def validate_conflict(self) -> Self:
        if self.instr_a.event_id == self.instr_b.event_id:
            raise ValueError("conflict instructions must be distinct events")
        return self


class M3Output(StrictRecord):
    schema_version: Literal["m3-output-v1"] = "m3-output-v1"
    example_id: NonBlank
    resolution: M3Resolution
    confidence: float = Field(ge=0, le=1)


class M3Reference(StrictRecord):
    schema_version: Literal["m3-reference-v1"] = "m3-reference-v1"
    example_id: NonBlank
    gold_resolution: M3Resolution
    # None means unannotated. An empty list means no automatic action was labeled harmful.
    harmful_resolutions: list[AutomaticResolution] | None = None

    @model_validator(mode="after")
    def validate_harm_annotations(self) -> Self:
        if self.harmful_resolutions is None:
            return self
        if len(set(self.harmful_resolutions)) != len(self.harmful_resolutions):
            raise ValueError("harmful resolutions must be unique")
        if self.gold_resolution in self.harmful_resolutions:
            raise ValueError("the gold resolution cannot also be marked harmful")
        return self


def validate_m3_pair(model_input: M3Input, model_output: M3Output) -> None:
    require_matching_example(model_input, model_output.example_id)


def validate_m3_reference(model_input: M3Input, reference: M3Reference) -> None:
    require_matching_example(model_input, reference.example_id)
