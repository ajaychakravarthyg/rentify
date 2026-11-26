"""Give an existing account admin rights (KYC review).

    docker compose exec backend python scripts/make_admin.py someone@example.com
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select

from app.db import SessionLocal
from app.models import User

if len(sys.argv) != 2:
    sys.exit(__doc__)
with SessionLocal() as db:
    user = db.scalar(select(User).where(User.email == sys.argv[1].lower()))
    if user is None:
        sys.exit(f"no account with email {sys.argv[1]}")
    user.is_admin = True
    db.commit()
    print(f"{user.email} is now an admin")
