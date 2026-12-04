from pydantic import BaseModel, Field

from app.common.business import Input


class Login(Input):
    username: str = Field(min_length=3, max_length=40)
    password: str = Field(min_length=8, max_length=128, repr=False)


class Registration(Login):
    displayName: str = Field(min_length=1, max_length=40)
    email: str = Field(min_length=5, max_length=160, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class UserResponse(BaseModel):
    id: int
    username: str
    email: str
    displayName: str


class AuthResponse(BaseModel):
    user: UserResponse
