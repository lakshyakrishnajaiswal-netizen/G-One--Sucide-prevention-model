"""All Pydantic models: the shared contract. Change shapes here only."""
import json
import re
from datetime import datetime, timezone
from typing import Annotated, Any, Literal, Optional

from pydantic import (AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field,
                      TypeAdapter, field_validator)

RiskLevel = Literal["low", "medium", "high"]
Sex = Literal["F", "M", "O"]
Role = Literal["patient", "doctor"]

_ISO_WITH_ZONE = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})")
_EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)
_DATETIME = TypeAdapter(AwareDatetime)


def to_utc_micros(text: str) -> int:
    """Microseconds since 1970 UTC, so times from different zones compare correctly."""
    delta = _DATETIME.validate_python(text) - _EPOCH
    return (delta.days * 86400 + delta.seconds) * 1_000_000 + delta.microseconds


def _check_time(value: str) -> str:
    if not _ISO_WITH_ZONE.fullmatch(value):
        raise ValueError("must be ISO 8601 with a time zone, e.g. 2026-12-26T18:00:00+05:30")
    _DATETIME.validate_python(value)  # rejects impossible dates
    return value


IsoTime = Annotated[str, AfterValidator(_check_time)]  # kept as text, exactly as received


class StrictModel(BaseModel):
    # forbid: unknown fields are rejected. strict: "24" is not accepted as 24.
    model_config = ConfigDict(extra="forbid", strict=True)


# ---------- auth and patient ----------
class Register(StrictModel):
    name: str = Field(min_length=1, max_length=100)
    age: int = Field(ge=0, le=120)
    sex: Sex
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=200)
    password: str = Field(min_length=8, max_length=200)
    consent: Literal[True]


class Login(StrictModel):
    email: str
    password: str


class Session(BaseModel):
    token: str
    role: Role
    name: str
    patient_id: Optional[str]


class Patient(StrictModel):
    patient_id: str
    name: str
    age: int = Field(ge=0, le=120)
    sex: Sex


class CheckinIn(StrictModel):
    mood: int = Field(ge=1, le=5)
    sleep_hours: float = Field(ge=0, le=24)
    note: str = Field(max_length=5000)
    phq9: list[Annotated[int, Field(ge=0, le=3)]] = Field(min_length=9, max_length=9)


class CheckinSaved(BaseModel):
    checkin_id: str
    created_at: str
    show_help: bool


class Checkin(BaseModel):
    checkin_id: str
    created_at: str
    mood: int
    sleep_hours: float
    note: str
    phq9: list[int]


# ---------- reports and reviews ----------
class Markers(StrictModel):
    # No defaults: every key must be sent. null means "not assessed".
    past_attempts: Optional[bool]
    coexisting_conditions: Optional[list[str]]
    sudden_changes: Optional[bool]
    crisis_language: Optional[bool]


class Assessment(StrictModel):
    method: Literal["demo_rules", "model"]
    risk_level: RiskLevel
    likelihood: Optional[float] = Field(ge=0, le=1)
    score: Optional[int]
    reasons: list[str]
    markers: Markers


class Report(StrictModel):
    schema_version: Literal["1.0"]
    report_id: str = Field(min_length=1)
    generated_at: IsoTime
    patient: Patient
    assessment: Assessment
    source_record_ids: list[str]


class Saved(BaseModel):
    report_id: str
    status: Literal["saved", "updated"]


class ReviewIn(StrictModel):
    note: str = Field(max_length=5000)
    next_step: str = Field(max_length=1000)


class Review(BaseModel):
    report_id: str
    note: str
    next_step: str
    reviewed_at: str


# ---------- doctor views ----------
class PatientItem(BaseModel):
    patient_id: str
    name: str
    age: int
    sex: Sex
    risk_level: Optional[RiskLevel]
    likelihood: Optional[float]
    generated_at: Optional[str]
    needs_review: bool


class PatientDetail(BaseModel):
    patient: Patient
    latest: Optional[Report]


class RiskCounts(BaseModel):
    low: int
    medium: int
    high: int
    not_assessed: int


class MoodDay(BaseModel):
    date: str
    average_mood: float


class Analytics(BaseModel):
    total_patients: int
    total_assessments: int
    by_risk_level: RiskCounts
    high_risk: list[PatientItem]
    recent: list[Report]
    mood_trend: list[MoodDay]


# ---------- teammate slots ----------
class Line(StrictModel):
    speaker: Literal["agent", "patient"]
    text: str


class VoiceRecord(StrictModel):
    record_id: str = Field(min_length=1)
    patient_id: str
    recorded_at: IsoTime
    language: str
    transcript: list[Line]
    markers: dict[str, Any]

    @field_validator("markers")
    @classmethod
    def real_json(cls, value):
        json.dumps(value, allow_nan=False)  # NaN and Infinity could not be sent back
        return value


Fraction = Annotated[float, Field(ge=0, le=1)]
Row = Annotated[list[Annotated[int, Field(ge=0)]], Field(min_length=3, max_length=3)]


class ModelMetrics(StrictModel):
    accuracy: Fraction
    precision: Fraction
    recall: Fraction
    f1: Fraction
    confusion_matrix: list[Row] = Field(min_length=3, max_length=3)  # rows = actual
    dataset: str
    evaluated_at: IsoTime


# ---------- ASQ quiz (extra; nothing is stored) ----------
class QuizRequest(StrictModel):
    age: int = Field(ge=8, le=120)
    answers: dict[str, str]


class QuizQuestion(BaseModel):
    id: str
    text: str
    options: Optional[list[str]]


class QuizStep(BaseModel):
    done: bool
    question: Optional[QuizQuestion]
    urgent: bool
    result: Optional[Literal["negative", "incomplete", "non_acute_positive", "acute_positive"]]
    action: Optional[str]
    help: str
