from typing import Any

from pydantic import BaseModel, Field, field_validator


class RunCreatePayload(BaseModel):
    topic: str = Field(..., min_length=4, max_length=200)
    business_goal: str = Field(..., min_length=4, max_length=400)
    target_audience: str = Field(..., min_length=2, max_length=120)
    constraints: str | None = Field(default=None, max_length=400)
    language: str = Field(default="zh-CN", max_length=20)

    @field_validator("topic", "business_goal", "target_audience", "constraints", mode="before")
    @classmethod
    def normalize_text(cls, value: Any) -> Any:
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value


class TaskCreatePayload(BaseModel):
    topic: str = Field(..., min_length=4, max_length=200)
    business_goal: str = Field(..., min_length=4, max_length=400)
    target_audience: str = Field(..., min_length=2, max_length=120)
    constraints: str | None = Field(default=None, max_length=400)
    language: str = Field(default="zh-CN", max_length=20)

    @field_validator("topic", "business_goal", "target_audience", "constraints", mode="before")
    @classmethod
    def normalize_text(cls, value: Any) -> Any:
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value


class ApiError(BaseModel):
    error: str
