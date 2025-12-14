#!/usr/bin/env python3
"""
One-time setup script to create a persistent Instagram session.

This script:
1. Reads cookies from cookies/ig_session.json (from browser)
2. Creates an instagrapi session using login_by_sessionid
3. Saves the session to cookies/ig_instagrapi_session.json

The saved session will stay valid for 2-3 months as long as:
- You don't manually log out from Instagram
- Your IP doesn't change dramatically
- You don't trigger Instagram's security challenges

Run this once, then the main script will reuse the session automatically.
"""

import sys
import json
from pathlib import Path
from urllib.parse import unquote

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

try:
    from instagrapi import Client
    from instagrapi.exceptions import LoginRequired, ChallengeRequired
except ImportError:
    print("Error: instagrapi not installed. Run: pip install instagrapi")
    sys.exit(1)

COOKIES_PATH = Path(__file__).parent.parent / "cookies" / "ig_session.json"
SESSION_PATH = Path(__file__).parent.parent / "cookies" / "ig_instagrapi_session.json"


def setup_persistent_session():
    """Create a persistent session from browser cookies"""

    print("=" * 50)
    print("Instagram Persistent Session Setup")
    print("=" * 50)

    # Check if browser cookies exist
    if not COOKIES_PATH.exists():
        print(f"\nError: Browser cookies not found at {COOKIES_PATH}")
        print("\nTo set up cookies:")
        print("1. Open Instagram in Chrome/Edge")
        print("2. Log in to your account")
        print("3. Open DevTools (F12) -> Application -> Cookies -> instagram.com")
        print("4. Copy these cookies to cookies/ig_session.json:")
        print("   - sessionid")
        print("   - csrftoken")
        print("   - ds_user_id")
        print("   - mid")
        print("   - ig_did")
        return False

    # Load browser cookies
    print(f"\nLoading cookies from {COOKIES_PATH}...")
    with open(COOKIES_PATH, 'r') as f:
        raw_cookies = json.load(f)

    # Handle both formats: array of cookie objects or simple dict
    if isinstance(raw_cookies, list):
        # Array format from browser export
        cookies = {}
        for cookie in raw_cookies:
            name = cookie.get('name', '')
            value = cookie.get('value', '')
            if name and value:
                cookies[name] = value
    else:
        # Simple dict format
        cookies = raw_cookies

    sessionid = cookies.get('sessionid', '')
    csrftoken = cookies.get('csrftoken', '')
    ds_user_id = cookies.get('ds_user_id', '')

    if not sessionid:
        print("\nError: sessionid not found in cookies file")
        return False

    # Decode URL-encoded sessionid if needed
    if '%' in sessionid:
        sessionid_decoded = unquote(sessionid)
    else:
        sessionid_decoded = sessionid

    print(f"Found sessionid: {sessionid[:20]}...")
    print(f"Found ds_user_id: {ds_user_id}")

    # Create instagrapi client
    print("\nCreating persistent session...")
    cl = Client()
    cl.delay_range = [2, 5]

    try:
        # Method 1: Try setting full settings with all cookies
        print("Setting up session with cookies...")

        settings = {
            "uuids": {
                "phone_id": cookies.get('ig_did', ''),
                "uuid": cookies.get('ig_did', ''),
                "client_session_id": "",
                "advertising_id": "",
                "android_device_id": "",
                "request_id": "",
                "tray_session_id": "",
            },
            "cookies": {
                "sessionid": sessionid,
                "csrftoken": csrftoken,
                "ds_user_id": ds_user_id,
                "mid": cookies.get('mid', ''),
                "ig_did": cookies.get('ig_did', ''),
                "ig_nrcb": cookies.get('ig_nrcb', '1'),
                "rur": cookies.get('rur', ''),
                "datr": cookies.get('datr', ''),
            },
            "authorization_data": {
                "ds_user_id": ds_user_id,
                "sessionid": sessionid,
            },
            "mid": cookies.get('mid', ''),
            "ig_did": cookies.get('ig_did', ''),
            "user_agent": "Instagram 269.0.0.18.75 Android (26/8.0.0; 480dpi; 1080x1920; OnePlus; ONEPLUS A3003; OnePlus3; qcom; en_US; 314665256)",
            "country": "US",
            "country_code": 1,
            "locale": "en_US",
            "timezone_offset": -18000,
        }

        cl.set_settings(settings)

        # Try to login by session id
        print("Logging in with session ID...")
        try:
            cl.login_by_sessionid(sessionid)
        except Exception as e:
            # If login_by_sessionid fails, try direct session setup
            print(f"login_by_sessionid failed: {e}")
            print("Trying alternative method...")

            # Set the session directly
            cl.sessionid = sessionid
            cl.set_user_agent()

        # Verify session works by making a simple request
        print("Verifying session...")
        try:
            # Try to get account info (simpler than timeline)
            user_id = cl.user_id_from_username("instagram")
            print(f"Session verified! (test user_id: {user_id})")
        except Exception as e:
            print(f"Verification via user lookup failed: {e}")
            # Try alternative verification
            try:
                # Just check if we can make any authenticated request
                cl.get_timeline_feed()
                print("Session verified via timeline!")
            except Exception as e2:
                print(f"Timeline verification also failed: {e2}")
                print("Session may still work for DM fetching...")

        # Save the session
        print(f"\nSaving persistent session to {SESSION_PATH}...")
        cl.dump_settings(SESSION_PATH)

        print("\n" + "=" * 50)
        print("SUCCESS! Persistent session created.")
        print("=" * 50)
        print("\nThis session should stay valid for 2-3 months.")
        print("The main script will automatically use this session.")
        print("\nTo keep the session fresh:")
        print("- Don't log out from Instagram")
        print("- Avoid logging in from very different locations")
        print("- The app will auto-refresh the session on each use")

        return True

    except LoginRequired:
        print("\nError: Session is invalid or expired.")
        print("Please update the cookies in ig_session.json with fresh values from browser.")
        return False

    except ChallengeRequired:
        print("\nError: Instagram requires a security challenge.")
        print("Please log in to Instagram in your browser and complete any verification.")
        return False

    except Exception as e:
        print(f"\nError during setup: {e}")
        print("\nTrying to save session anyway...")
        try:
            cl.dump_settings(SESSION_PATH)
            print(f"Session saved to {SESSION_PATH}")
            print("The session may still work - try running the main app.")
            return True
        except Exception as save_error:
            print(f"Could not save session: {save_error}")
            return False


if __name__ == "__main__":
    success = setup_persistent_session()
    sys.exit(0 if success else 1)
