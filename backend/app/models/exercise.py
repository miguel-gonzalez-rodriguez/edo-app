import enum
from typing import Optional, List

from sqlalchemy import String, Integer, Text, ForeignKey, Table, Column, Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ExerciseCategory(str, enum.Enum):
    tecnica = "tecnica"
    tactica_individual = "tactica_individual"
    tactica_colectiva = "tactica_colectiva"
    juego_colectivo = "juego_colectivo"


exercise_concept_assoc = Table(
    "exercise_concept_assoc",
    Base.metadata,
    Column("exercise_id", ForeignKey("exercises.id", ondelete="CASCADE"), primary_key=True),
    Column("concept_id", ForeignKey("exercise_concepts.id", ondelete="CASCADE"), primary_key=True),
)


class ExerciseConcept(Base):
    __tablename__ = "exercise_concepts"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)

    exercises: Mapped[List["Exercise"]] = relationship(
        secondary=exercise_concept_assoc, back_populates="concepts"
    )


class ExerciseImage(Base):
    __tablename__ = "exercise_images"

    id: Mapped[int] = mapped_column(primary_key=True)
    exercise_id: Mapped[int] = mapped_column(ForeignKey("exercises.id", ondelete="CASCADE"))
    url: Mapped[str] = mapped_column(String(500))

    exercise: Mapped["Exercise"] = relationship(back_populates="images")


class Exercise(Base):
    __tablename__ = "exercises"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    duration_min: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    category: Mapped[ExerciseCategory] = mapped_column(SAEnum(ExerciseCategory, native_enum=False))
    owner_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    concepts: Mapped[List["ExerciseConcept"]] = relationship(
        secondary=exercise_concept_assoc, back_populates="exercises"
    )
    images: Mapped[List["ExerciseImage"]] = relationship(
        back_populates="exercise", cascade="all, delete-orphan"
    )
    owner: Mapped[Optional["User"]] = relationship(viewonly=True)
