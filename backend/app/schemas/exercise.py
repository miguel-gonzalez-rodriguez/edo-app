from typing import Any, Optional, List

from pydantic import BaseModel, model_validator

from app.models.exercise import ExerciseCategory


class ConceptCreate(BaseModel):
    name: str


class ConceptRead(BaseModel):
    id: int
    name: str

    model_config = {"from_attributes": True}


class ExerciseImageRead(BaseModel):
    id: int
    url: str

    model_config = {"from_attributes": True}


class ExerciseCreate(BaseModel):
    name: str
    description: Optional[str] = None
    duration_min: Optional[int] = None
    category: ExerciseCategory
    concept_ids: List[int] = []
    is_shared: bool = False


class ExerciseUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    duration_min: Optional[int] = None
    category: Optional[ExerciseCategory] = None
    concept_ids: Optional[List[int]] = None


class ExerciseRead(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    duration_min: Optional[int] = None
    category: ExerciseCategory
    owner_id: Optional[int] = None
    owner_name: Optional[str] = None
    concepts: List[ConceptRead] = []
    images: List[ExerciseImageRead] = []

    model_config = {"from_attributes": True}

    @model_validator(mode='wrap')
    @classmethod
    def extract_owner_name(cls, data: Any, handler: Any) -> 'ExerciseRead':
        result = handler(data)
        if not isinstance(data, dict) and hasattr(data, 'owner'):
            result.owner_name = data.owner.name if data.owner else None
        return result
