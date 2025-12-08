#!/usr/bin/env python3
"""
Setup a new bot account for the production account pool.
This script helps you add Instagram accounts to rotate for API requests.

Usage:
  python setup_bot_account.py <username> <password>

The script will:
1. Login to Instagram
2. Handle 2FA if needed
3. Save the session to cookies/accounts/<username>.json
"""

import sys
import json
from pathlib import Path

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

try:
    from instagrapi import Client
    from instagrapi.exceptions import LoginRequired, ChallengeRequired, TwoFactorRequired
except ImportError:
    print("Error: instagrapi not installed. Run: pip install instagrapi")
    sys.exit(1)

ACCOUNTS_DIR = Path(__file__).parent.parent / "cookies" / "accounts"


def setup_account(username, password):
    """Setup and save account session"""
    print(f"\nSetting up account: {username}")
    print("=" * 50)

    cl = Client()

    # Device settings (randomize for each account)
    import random
    devices = [
        {"manufacturer": "Samsung", "device": "SM-G960F", "model": "Galaxy S9"},
        {"manufacturer": "Google", "device": "Pixel 4", "model": "Pixel 4"},
        {"manufacturer": "OnePlus", "device": "ONEPLUS A6003", "model": "OnePlus 6"},
        {"manufacturer": "Xiaomi", "device": "MI 9", "model": "Mi 9"},
        {"manufacturer": "Huawei", "device": "EML-L29", "model": "P20 Pro"},
    ]
    device = random.choice(devices)

    cl.set_device({
        "app_version": "269.0.0.18.75",
        "android_version": random.randint(28, 33),
        "android_release": f"{random.randint(9, 13)}.0",
        "dpi": "480dpi",
        "resolution": "1080x2340",
        "manufacturer": device["manufacturer"],
        "device": device["device"],
        "model": device["model"],
        "cpu": "qcom",
        "version_code": "314665256"
    })

    try:
        # Try to login
        print("Logging in...")
        cl.login(username, password)
        print("Login successful!")

    except TwoFactorRequired:
        print("\n2FA Required!")
        code = input("Enter 2FA code from your authenticator app: ").strip()
        cl.two_factor_login(code)
        print("2FA login successful!")

    except ChallengeRequired:
        print("\nChallenge required! Instagram needs verification.")
        print("Please:")
        print("1. Open Instagram app on your phone")
        print("2. Complete the verification")
        print("3. Try running this script again")
        return False

    except Exception as e:
        print(f"Login failed: {e}")
        return False

    # Save session
    ACCOUNTS_DIR.mkdir(parents=True, exist_ok=True)
    session_path = ACCOUNTS_DIR / f"{username}.json"

    cl.dump_settings(session_path)
    print(f"\nSession saved to: {session_path}")

    # Test the session
    print("\nTesting session...")
    try:
        user_info = cl.account_info()
        print(f"Logged in as: {user_info.username}")
        print(f"Account ID: {user_info.pk}")
        print("\n✓ Account setup complete!")
        return True
    except Exception as e:
        print(f"Session test failed: {e}")
        return False


def list_accounts():
    """List all configured accounts"""
    if not ACCOUNTS_DIR.exists():
        print("No accounts directory found.")
        return

    accounts = list(ACCOUNTS_DIR.glob("*.json"))
    if not accounts:
        print("No accounts configured.")
        return

    print("\nConfigured accounts:")
    print("-" * 30)
    for acc in accounts:
        print(f"  - {acc.stem}")
    print(f"\nTotal: {len(accounts)} accounts")


def main():
    if len(sys.argv) < 2:
        print("Instagram Bot Account Setup")
        print("=" * 50)
        print("\nUsage:")
        print("  python setup_bot_account.py <username> <password>")
        print("  python setup_bot_account.py --list")
        print("\nExamples:")
        print("  python setup_bot_account.py mybot123 mypassword")
        print("  python setup_bot_account.py --list")
        print("\nFor production, you should have 5-10 bot accounts")
        print("to handle rate limits effectively.")
        return

    if sys.argv[1] == "--list":
        list_accounts()
        return

    if len(sys.argv) < 3:
        print("Error: Please provide both username and password")
        return

    username = sys.argv[1]
    password = sys.argv[2]

    success = setup_account(username, password)
    if success:
        list_accounts()


if __name__ == "__main__":
    main()
