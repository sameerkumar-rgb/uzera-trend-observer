from pydantic import BaseModel


class StatusUpdate(BaseModel):
    status: str


class NotesUpdate(BaseModel):
    notes: str


class AngleUpdate(BaseModel):
    angle: str


class DraftUpdate(BaseModel):
    title: str = ""
    body: str = ""


class KPIUpdate(BaseModel):
    value: int


class PreferencesUpdate(BaseModel):
    theme: str = "dark"
    sort_by: str = "score"
    active_personas: list[str] = []
    status_filter: str = "all"


class AskRequest(BaseModel):
    question: str
