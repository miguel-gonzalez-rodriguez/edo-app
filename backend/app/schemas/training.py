import datetime
from typing import Optional, List

from pydantic import BaseModel

from app.schemas.exercise import ExerciseRead


class SessionExerciseRead(BaseModel):
    id: int
    exercise_id: int
    order: int
    notes: Optional[str] = None
    exercise: ExerciseRead

    model_config = {"from_attributes": True}


class TrainingSessionCreate(BaseModel):
    date: datetime.date
    duration_min: Optional[int] = None
    objectives: Optional[str] = None


class TrainingSessionUpdate(BaseModel):
    date: Optional[datetime.date] = None
    duration_min: Optional[int] = None
    objectives: Optional[str] = None


class TrainingSessionRead(BaseModel):
    id: int
    team_id: int
    date: datetime.date
    duration_min: Optional[int] = None
    objectives: Optional[str] = None
    exercises: List[SessionExerciseRead] = []

    model_config = {"from_attributes": True}


class AddExerciseToSession(BaseModel):
    exercise_id: int
    notes: Optional[str] = None


class ReorderExercises(BaseModel):
    order: List[int]  # IDs de SessionExercise en el nuevo orden


class AttendanceRecord(BaseModel):
    player_id: int
    present: bool
    notes: Optional[str] = None


class AttendanceBatch(BaseModel):
    records: List[AttendanceRecord]


class AttendanceRead(BaseModel):
    id: int
    player_id: int
    present: bool
    notes: Optional[str] = None
    player_name: str
    player_number: int
    player_team_id: int

    model_config = {"from_attributes": True}
