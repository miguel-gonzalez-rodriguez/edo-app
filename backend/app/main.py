from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
import os

from app.routers import auth, clubs, teams, players, concepts, exercises, training, matches, players_lookup

load_dotenv()

app = FastAPI(title="EDO App", version="1.0.0")

cors_origins = os.environ.get("CORS_ORIGINS", "http://localhost:5173").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

upload_dir = os.environ.get("UPLOAD_DIR", "./uploads")
os.makedirs(upload_dir, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=upload_dir), name="uploads")


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(clubs.router)
app.include_router(teams.router)
app.include_router(players.router)
app.include_router(concepts.router)
app.include_router(exercises.router)
app.include_router(training.router)
app.include_router(matches.router)
app.include_router(players_lookup.router)
