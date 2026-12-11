"""Admin command line. Creates the first admin without any password in code or files.

    cd backend
    ..\\.venv\\Scripts\\python.exe -m app.manage create-user <username> --role admin
    ..\\.venv\\Scripts\\python.exe -m app.manage telegram-setup     (Telegram alerts; asks for the bot token)
"""
import argparse
import getpass
import sys
import time

from . import telegram
from .accounts import ROLES, create_user

WAIT_FOR_START_S = 180


def main() -> None:
    p = argparse.ArgumentParser(prog="python -m app.manage")
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("create-user", help="create an account (asks for the password)")
    c.add_argument("username")
    c.add_argument("--role", choices=ROLES, default="admin")
    sub.add_parser("telegram-setup", help="connect Telegram alerts to your own chat (asks for the bot token)")
    args = p.parse_args()
    if args.cmd == "telegram-setup":
        try:
            telegram_setup()
        except telegram.TelegramError as e:
            sys.exit(str(e))
        return
    pw = getpass.getpass("Password (10+ characters): ")
    if len(pw) < 10 or pw != getpass.getpass("Again: "):
        sys.exit("Passwords must match and be at least 10 characters.")
    uid = create_user(args.username, pw, args.role)
    print(f"Created {args.role} '{args.username}' (id {uid}).")


def telegram_setup() -> None:
    """Token typed hidden, checked with getMe; the chat is found from the owner pressing Start in Telegram."""
    print("Create a bot: in Telegram, message @BotFather, send /newbot and follow its steps. It gives you a token.")
    token = getpass.getpass("Paste the bot token (hidden): ").strip()
    if not token:
        sys.exit("No token entered.")
    bot = telegram.call(token, "getMe")
    print(f"Token works: bot @{bot.get('username')}.")
    _, offset = telegram.private_chats(token)  # skip messages sent before now
    print(f"Now open https://t.me/{bot.get('username')} on your phone and press Start (or send any message).")
    print(f"Waiting up to {WAIT_FOR_START_S // 60} minutes...")
    deadline = time.monotonic() + WAIT_FOR_START_S
    while time.monotonic() < deadline:
        chats, offset = telegram.private_chats(token, offset, timeout=20)
        for c in chats:
            if input(f"Send lake alerts to {c['name']}? [y/N] ").strip().lower() == "y":
                path = telegram.save_settings(token, c["chat_id"], c["name"])
                telegram.send(telegram.TEST_TEXT, telegram.load_settings(path))
                print(f"Saved to {path} (kept out of git). A test message is on its way to your Telegram.")
                return
    sys.exit("No message reached the bot in time. Press Start in the bot's chat and run this again.")


if __name__ == "__main__":
    main()
