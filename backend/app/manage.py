"""Admin command line. Creates the first admin without any password in code or files.

    cd backend
    ..\\.venv\\Scripts\\python.exe -m app.manage create-user <username> --role admin
"""
import argparse
import getpass
import sys

from .accounts import ROLES, create_user


def main() -> None:
    p = argparse.ArgumentParser(prog="python -m app.manage")
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("create-user", help="create an account (asks for the password)")
    c.add_argument("username")
    c.add_argument("--role", choices=ROLES, default="admin")
    args = p.parse_args()
    pw = getpass.getpass("Password (10+ characters): ")
    if len(pw) < 10 or pw != getpass.getpass("Again: "):
        sys.exit("Passwords must match and be at least 10 characters.")
    uid = create_user(args.username, pw, args.role)
    print(f"Created {args.role} '{args.username}' (id {uid}).")


if __name__ == "__main__":
    main()
