"""Shared boundary types for the draft M2-M4 product-session contracts."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints

NonBlank = Annotated[str, StringConstraints(pattern=r"\S")]


class StrictRecord(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class SessionExample(StrictRecord):
    example_id: NonBlank
    session_id: NonBlank


class Participant(StrictRecord):
    participant_id: NonBlank
    kind: Literal["human", "agent"]
    role: NonBlank | None = None


def require_matching_example(example: SessionExample, output_id: str) -> None:
    if output_id != example.example_id:
        raise ValueError("input and output example_id values must match")
