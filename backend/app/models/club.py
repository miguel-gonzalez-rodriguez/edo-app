from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base
from typing import Optional


class Club(Base):
    __tablename__ = "clubs"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    logo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    active_season: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
