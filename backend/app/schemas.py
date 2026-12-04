from pydantic import BaseModel, EmailStr, Field
from typing import Optional

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str | None = None
    phone_number: str = Field(min_length=7, max_length=16, pattern=r"^\+?[0-9]{7,15}$")

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    id: int
    email: EmailStr
    name: str | None = None
    phone_number: str | None = None

    class Config:
        from_attributes = True

class GenerateNotesRequest(BaseModel):
    video_id: str
    start_seconds: int | None = None
    end_seconds: int | None = None
    custom_instruction: str | None = None

class ConceptSection(BaseModel):
    heading: str
    timestamp: str | None = None
    bullets: list[str]

class GlossaryItem(BaseModel):
    term: str
    definition: str

class QuizItem(BaseModel):
    question: str
    answer: str

class VideoNotes(BaseModel):
    title: str
    tldr: str
    duration_seconds: int | None = None
    key_concepts: list[ConceptSection]
    glossary: list[GlossaryItem]
    revision_questions: list[QuizItem]

class Token(BaseModel):
    access_token: str
    token_type: str
    user_name: str | None = None
    user_email: str | None = None
    user_phone: str | None = None

class TokenData(BaseModel):
    id: Optional[str] = None
    token_id: Optional[str] = None

class OtpRequest(BaseModel):
    email: EmailStr

class OtpVerify(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6, pattern=r"^[0-9]{6}$")

class ForgotPasswordRequest(BaseModel):
    email: EmailStr

class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6, pattern=r"^[0-9]{6}$")
    new_password: str = Field(min_length=6)

class SessionInfo(BaseModel):
    id: int
    device_name: str | None = None
    ip_address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    created_at: str | None = None
    revoked: bool = False
    is_current: bool = False

    class Config:
        from_attributes = True

class MyNoteItem(BaseModel):
    note_id: int
    video_id: str
    title: str
    duration_seconds: int | None = None
    created_at: str | None = None
