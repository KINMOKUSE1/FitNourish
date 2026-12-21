"""Local administrator provisioning; no default credentials or HTTP endpoint."""

import argparse
import getpass
import sys

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import get_engine, passwords
from app.models import Account


def main() -> int:
    parser = argparse.ArgumentParser(description="Create a local FitNourish admin")
    parser.add_argument("--email", required=True)
    parser.add_argument(
        "--password-stdin",
        action="store_true",
        help="Read password and confirmation from two stdin lines",
    )
    args = parser.parse_args()
    try:
        email = str(TypeAdapter(EmailStr).validate_python(args.email)).lower()
    except ValidationError:
        print("Invalid email", file=sys.stderr)
        return 1
    if args.password_stdin:
        password = sys.stdin.readline().rstrip("\r\n")
        confirmation = sys.stdin.readline().rstrip("\r\n")
    else:
        password = getpass.getpass("New administrator password: ")
        confirmation = getpass.getpass("Confirm password: ")
    if not password or len(password) > 1024 or password != confirmation:
        print("Passwords must match and contain 1 to 1024 characters", file=sys.stderr)
        return 1
    with Session(get_engine()) as db:
        db.add(
            Account(
                email_key=email, role="admin", password_hash=passwords.hash(password)
            )
        )
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            print("Account already exists; no changes made", file=sys.stderr)
            return 1
    print("Administrator created")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
