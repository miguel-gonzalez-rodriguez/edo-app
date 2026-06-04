import os
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.exercise import Exercise, ExerciseCategory, ExerciseConcept, ExerciseImage
from app.models.user import User, UserRole
from app.schemas.exercise import ExerciseCreate, ExerciseRead, ExerciseUpdate

router = APIRouter(prefix="/exercises", tags=["exercises"])

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
IMAGE_EXT = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def _can_modify(exercise: Exercise, user: User) -> bool:
    if user.role == UserRole.admin:
        return True
    return exercise.owner_id == user.id


@router.get("", response_model=List[ExerciseRead])
def list_exercises(
    category: Optional[ExerciseCategory] = Query(None),
    concept_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Exercise)
    if current_user.role != UserRole.admin:
        q = q.filter(
            (Exercise.owner_id == None) | (Exercise.owner_id == current_user.id)
        )
    if category:
        q = q.filter(Exercise.category == category)
    if concept_id:
        q = q.filter(Exercise.concepts.any(ExerciseConcept.id == concept_id))
    return q.all()


@router.post("", response_model=ExerciseRead, status_code=201)
def create_exercise(
    data: ExerciseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    owner_id = None if data.is_shared else current_user.id
    exercise = Exercise(
        name=data.name,
        description=data.description,
        duration_min=data.duration_min,
        category=data.category,
        owner_id=owner_id,
    )
    if data.concept_ids:
        concepts = db.query(ExerciseConcept).filter(
            ExerciseConcept.id.in_(data.concept_ids)
        ).all()
        exercise.concepts = concepts
    db.add(exercise)
    db.commit()
    db.refresh(exercise)
    return exercise


@router.get("/{exercise_id}", response_model=ExerciseRead)
def get_exercise(
    exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = db.get(Exercise, exercise_id)
    if not exercise:
        raise HTTPException(status_code=404, detail="Ejercicio no encontrado")
    if current_user.role != UserRole.admin:
        if exercise.owner_id is not None and exercise.owner_id != current_user.id:
            raise HTTPException(status_code=403)
    return exercise


@router.put("/{exercise_id}", response_model=ExerciseRead)
def update_exercise(
    exercise_id: int,
    data: ExerciseUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = db.get(Exercise, exercise_id)
    if not exercise:
        raise HTTPException(status_code=404)
    if not _can_modify(exercise, current_user):
        raise HTTPException(status_code=403)
    for field, value in data.model_dump(exclude={"concept_ids"}, exclude_none=True).items():
        setattr(exercise, field, value)
    if data.concept_ids is not None:
        concepts = db.query(ExerciseConcept).filter(
            ExerciseConcept.id.in_(data.concept_ids)
        ).all()
        exercise.concepts = concepts
    db.commit()
    db.refresh(exercise)
    return exercise


@router.delete("/{exercise_id}", status_code=204)
def delete_exercise(
    exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = db.get(Exercise, exercise_id)
    if not exercise:
        raise HTTPException(status_code=404)
    if not _can_modify(exercise, current_user):
        raise HTTPException(status_code=403)
    db.delete(exercise)
    db.commit()


@router.post("/{exercise_id}/images", response_model=ExerciseRead)
def upload_image(
    exercise_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = db.get(Exercise, exercise_id)
    if not exercise:
        raise HTTPException(status_code=404)
    if not _can_modify(exercise, current_user):
        raise HTTPException(status_code=403)
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Formato de imagen no válido")

    ext = IMAGE_EXT[file.content_type]
    filename = f"{uuid.uuid4()}.{ext}"
    upload_dir = os.environ.get("UPLOAD_DIR", "./uploads")
    filepath = os.path.join(upload_dir, filename)
    with open(filepath, "wb") as f:
        f.write(file.file.read())

    image = ExerciseImage(exercise_id=exercise_id, url=f"/uploads/{filename}")
    db.add(image)
    db.commit()
    db.refresh(exercise)
    return exercise


@router.delete("/{exercise_id}/images/{image_id}", response_model=ExerciseRead)
def delete_image(
    exercise_id: int,
    image_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = db.get(Exercise, exercise_id)
    if not exercise:
        raise HTTPException(status_code=404)
    if not _can_modify(exercise, current_user):
        raise HTTPException(status_code=403)
    image = db.get(ExerciseImage, image_id)
    if not image or image.exercise_id != exercise_id:
        raise HTTPException(status_code=404)
    db.delete(image)
    db.commit()
    db.refresh(exercise)
    return exercise
