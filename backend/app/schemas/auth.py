from datetime import datetime
from pydantic import BaseModel


class CaregiverRead(BaseModel):
    id: str
    display_name: str
    email: str | None = None
    created_at: datetime | None = None
