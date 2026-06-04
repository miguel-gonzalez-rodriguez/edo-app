from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_admin
from app.models.exercise import ExerciseConcept
from app.models.user import User
from app.schemas.exercise import ConceptCreate, ConceptRead

router = APIRouter(prefix="/concepts", tags=["concepts"])


@router.get("", response_model=List[ConceptRead])
def list_concepts(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return db.query(ExerciseConcept).order_by(ExerciseConcept.name).all()


@router.post("", response_model=ConceptRead, status_code=201)
def create_concept(
    data: ConceptCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    if db.query(ExerciseConcept).filter(ExerciseConcept.name == data.name).first():
        raise HTTPException(status_code=400, detail="Concepto ya existe")
    concept = ExerciseConcept(name=data.name)
    db.add(concept)
    db.commit()
    db.refresh(concept)
    return concept


@router.delete("/{concept_id}", status_code=204)
def delete_concept(
    concept_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    concept = db.get(ExerciseConcept, concept_id)
    if not concept:
        raise HTTPException(status_code=404, detail="Concepto no encontrado")
    db.delete(concept)
    db.commit()
