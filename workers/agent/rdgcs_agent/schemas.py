from enum import StrEnum

from pydantic import BaseModel, Field


class ContentType(StrEnum):
    image = "image"
    video = "video"
    short_drama = "short_drama"


class IntentRequest(BaseModel):
    raw_input: str = Field(min_length=1)
    content_type: ContentType | None = None


class SuggestedQuestion(BaseModel):
    field: str
    question: str
    options: list[str] = Field(default_factory=list)


class IntentAnalysis(BaseModel):
    content_type: ContentType
    user_goal: str | None = None
    intent_summary: str
    known_fields: list[str]
    missing_fields: list[str]
    suggested_tags: dict[str, list[str]] = Field(default_factory=dict)
    suggested_questions: list[SuggestedQuestion] = Field(default_factory=list)
    confidence: float = Field(ge=0, le=1)
