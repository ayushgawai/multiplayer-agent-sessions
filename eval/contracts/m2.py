"""Draft M2 instruction attribution contract for product-session evaluation."""

from typing import Literal, Self

from pydantic import Field, model_validator

from eval.contracts._session import (
    NonBlank,
    Participant,
    SessionExample,
    StrictRecord,
    require_matching_example,
)


class M2Event(StrictRecord):
    event_id: NonBlank
    sequence: int = Field(ge=0)
    text: NonBlank
    actor_id: NonBlank | None = None


class M2Input(SessionExample):
    schema_version: Literal["m2-input-v1"] = "m2-input-v1"
    instruction: M2Event
    event_window: list[M2Event] = Field(max_length=20)
    roster: list[Participant] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_context(self) -> Self:
        roster_ids = {person.participant_id for person in self.roster}
        if len(roster_ids) != len(self.roster) or "shared" in roster_ids:
            raise ValueError(
                "roster IDs must be unique and cannot use the reserved ID 'shared'"
            )
        events = [*self.event_window, self.instruction]
        sequences = [event.sequence for event in events]
        if sequences != sorted(set(sequences)):
            raise ValueError("event_window must be ordered and precede the instruction")
        if len({event.event_id for event in events}) != len(events):
            raise ValueError("input event IDs must be unique")
        if any(
            event.actor_id is not None and event.actor_id not in roster_ids
            for event in events
        ):
            raise ValueError("event actor is missing from the roster")
        return self


class M2Output(StrictRecord):
    schema_version: Literal["m2-output-v1"] = "m2-output-v1"
    example_id: NonBlank
    addressee_id: NonBlank
    confidence: float = Field(ge=0, le=1)


class M2Reference(StrictRecord):
    schema_version: Literal["m2-reference-v1"] = "m2-reference-v1"
    example_id: NonBlank
    gold_actor: NonBlank


def _validate_addressee(model_input: M2Input, addressee_id: str) -> None:
    if addressee_id != "shared" and all(
        person.participant_id != addressee_id for person in model_input.roster
    ):
        raise ValueError("addressee must be a roster participant or 'shared'")


def validate_m2_pair(model_input: M2Input, model_output: M2Output) -> None:
    require_matching_example(model_input, model_output.example_id)
    _validate_addressee(model_input, model_output.addressee_id)


def validate_m2_reference(model_input: M2Input, reference: M2Reference) -> None:
    require_matching_example(model_input, reference.example_id)
    _validate_addressee(model_input, reference.gold_actor)
