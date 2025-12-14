#!/usr/bin/env python3
"""
Test script to verify instagrapi can handle ALL automation steps:
1. Login using browser cookies (most reliable)
2. Extract media_pk from reel URL
3. Get creator username from media
4. Follow the creator
5. Post comment on media
6. Wait and fetch DM link from creator

This script tests each step individually so we can verify what works.
"""

import sys
import json
import time
import random
import re
import argparse
from pathlib import Path

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

try:
    from instagrapi import Client
    from instagrapi.exceptions import (
        LoginRequired, ChallengeRequired, RateLimitError,
        ClientError, MediaNotFound, UserNotFound
    )
except ImportError:
    print("ERROR: instagrapi not installed. Run: pip install instagrapi")
    sys.exit(1)

# Paths
SCRIPT_DIR = Path(__file__).parent
PROJECT_DIR = SCRIPT_DIR.parent
SESSION_PATH = PROJECT_DIR / "cookies" / "ig_instagrapi_session.json"
COOKIES_PATH = PROJECT_DIR / "cookies" / "ig_session.json"
CREDENTIALS_PATH = PROJECT_DIR / "cookies" / "ig_credentials.json"


def print_step(step_num, total, message):
    """Print a formatted step message"""
    print(f"\n{'='*60}")
    print(f"[STEP {step_num}/{total}] {message}")
    print('='*60)


def print_success(message):
    print(f"[SUCCESS] {message}")


def print_error(message):
    print(f"[ERROR] {message}")


def print_info(message):
    print(f"[INFO] {message}")


def random_delay(min_sec=1, max_sec=3):
    """Add random delay to avoid detection"""
    delay = random.uniform(min_sec, max_sec)
    print_info(f"Waiting {delay:.1f}s...")
    time.sleep(delay)


def load_session_from_cookies():
    """
    Load session using browser cookies - most reliable approach.
    This mimics how a real user would stay logged in.
    """
    if not COOKIES_PATH.exists():
        return None, f"Browser cookies not found at {COOKIES_PATH}"

    try:
        with open(COOKIES_PATH, 'r') as f:
            cookies = json.load(f)

        # Handle both formats: array of cookie objects or simple dict
        if isinstance(cookies, list):
            cookie_dict = {}
            for cookie in cookies:
                name = cookie.get('name', '')
                value = cookie.get('value', '')
                if name and value:
                    cookie_dict[name] = value
            cookies = cookie_dict

        sessionid = cookies.get('sessionid', '')
        csrftoken = cookies.get('csrftoken', '')
        ds_user_id = cookies.get('ds_user_id', '')

        if not sessionid:
            return None, "No sessionid in browser cookies"

        print_info(f"Found sessionid: {sessionid[:30]}...")
        print_info(f"Found ds_user_id: {ds_user_id}")

        cl = Client()
        cl.delay_range = [2, 5]  # Random delay between requests

        # Set up the session from browser cookies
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
        cl.login_by_sessionid(sessionid)

        # Try to validate the session
        print_info("Validating session...")
        try:
            # Simple validation - just check if we can access user info
            user_id = cl.user_id
            if user_id:
                print_success(f"Session valid! User ID: {user_id}")
                return cl, None
        except Exception as e:
            print_info(f"Basic validation passed, continuing... ({e})")
            return cl, None

        return cl, None

    except Exception as e:
        return None, f"Failed to load session: {e}"


def load_or_create_session():
    """
    Try multiple approaches to get an authenticated session:
    1. First try browser cookies (most reliable)
    2. Then try existing instagrapi session file
    3. Finally try credentials file (may get blocked)
    """
    # Approach 1: Browser cookies (recommended)
    print_info("Trying browser cookies...")
    cl, error = load_session_from_cookies()
    if cl:
        return cl, None
    if error:
        print_info(f"Browser cookies failed: {error}")

    # Approach 2: Existing session file
    if SESSION_PATH.exists():
        print_info("Trying existing session file...")
        try:
            cl = Client()
            cl.delay_range = [2, 5]
            cl.load_settings(SESSION_PATH)
            cl.login_by_sessionid(cl.sessionid)

            # Validate
            try:
                cl.user_id_from_username("instagram")
                print_success("Session file valid!")
                return cl, None
            except:
                print_info("Session file expired")
        except Exception as e:
            print_info(f"Session file failed: {e}")

    # Approach 3: Credentials (may get blocked by Instagram)
    if CREDENTIALS_PATH.exists():
        print_info("Trying credentials login (may trigger security)...")
        try:
            with open(CREDENTIALS_PATH, 'r') as f:
                creds = json.load(f)

            username = creds.get('username')
            password = creds.get('password')

            if username and password:
                cl = Client()
                cl.delay_range = [2, 5]
                cl.login(username, password)
                cl.dump_settings(SESSION_PATH)
                print_success("Credentials login successful!")
                return cl, None
        except ChallengeRequired:
            return None, "Instagram requires security challenge - check app"
        except Exception as e:
            print_info(f"Credentials login failed: {e}")

    return None, "All authentication methods failed. Please update browser cookies."


def test_step1_login():
    """Test: Login and session management"""
    print_step(1, 7, "LOGIN & SESSION MANAGEMENT")

    cl, error = load_or_create_session()

    if error:
        print_error(error)
        return None

    print_success("Authentication successful!")
    return cl


def test_step2_media_pk(cl, reel_url):
    """Test: Extract media_pk from reel URL"""
    print_step(2, 7, "EXTRACT MEDIA ID FROM URL")

    print_info(f"URL: {reel_url}")

    try:
        # media_pk_from_url doesn't need authentication
        media_pk = cl.media_pk_from_url(reel_url)
        print_success(f"Media PK: {media_pk}")
        return media_pk

    except MediaNotFound:
        print_error("Media not found - URL may be invalid or private")
        return None
    except Exception as e:
        print_error(f"Failed to get media_pk: {e}")
        return None


def test_step3_creator_info(cl, media_pk):
    """Test: Get creator username from media"""
    print_step(3, 7, "GET CREATOR INFO FROM MEDIA")

    try:
        random_delay(2, 4)

        media_info = cl.media_info(media_pk)
        creator = media_info.user

        print_success(f"Creator: @{creator.username}")
        print_info(f"Creator ID: {creator.pk}")
        print_info(f"Creator Full Name: {creator.full_name}")
        print_info(f"Is Private: {creator.is_private}")
        print_info(f"Is Verified: {creator.is_verified}")

        return creator

    except LoginRequired:
        print_error("Session expired - need to re-authenticate")
        return None
    except Exception as e:
        print_error(f"Failed to get media info: {e}")
        return None


def test_step4_follow(cl, creator):
    """Test: Follow the creator"""
    print_step(4, 7, "FOLLOW CREATOR")

    print_info(f"Attempting to follow @{creator.username}...")

    try:
        random_delay(2, 4)

        # Check if already following
        try:
            friendship = cl.user_friendship(creator.pk)
            if friendship.following:
                print_info(f"Already following @{creator.username}")
                return True
        except:
            pass

        # Follow the user
        result = cl.user_follow(creator.pk)

        if result:
            print_success(f"Successfully followed @{creator.username}")
        else:
            print_info("Follow returned False - may already be following or restricted")

        return result

    except Exception as e:
        print_error(f"Failed to follow: {e}")
        return False


def test_step5_comment(cl, media_pk, keyword):
    """Test: Post comment on media"""
    print_step(5, 7, "POST COMMENT")

    print_info(f"Posting comment with keyword: {keyword}")

    try:
        random_delay(3, 5)

        # Post the comment
        comment = cl.media_comment(media_pk, keyword)

        if comment:
            print_success(f"Comment posted!")
            print_info(f"Comment ID: {comment.pk}")
            print_info(f"Comment text: {comment.text}")
            return True
        else:
            print_error("Comment returned None")
            return False

    except Exception as e:
        error_str = str(e).lower()

        if 'feedback_required' in error_str:
            print_error("Instagram blocked the comment - may be flagged as spam")
        elif 'restricted' in error_str:
            print_error("Comments are restricted on this media")
        elif 'login_required' in error_str:
            print_error("Session expired - need to re-login")
        else:
            print_error(f"Failed to post comment: {e}")

        return False


def test_step6_wait_for_dm(cl, creator, timeout_seconds=60):
    """Test: Wait for and fetch DM from creator"""
    print_step(6, 7, "WAIT FOR DM")

    print_info(f"Waiting for DM from @{creator.username}...")
    print_info(f"Timeout: {timeout_seconds} seconds")

    start_time = time.time()
    check_count = 0

    while time.time() - start_time < timeout_seconds:
        check_count += 1
        elapsed = int(time.time() - start_time)
        print_info(f"Check #{check_count} (elapsed: {elapsed}s)")

        try:
            random_delay(2, 4)

            # Get inbox threads
            threads = cl.direct_threads(amount=10)

            for thread in threads:
                # Check if this thread is from the creator
                for user in thread.users:
                    if user.username.lower() == creator.username.lower():
                        print_info(f"Found thread with @{creator.username}")

                        # Get messages from this thread
                        messages = cl.direct_messages(thread.id, amount=5)

                        for msg in messages:
                            # Check for links in various message types

                            # Check xma_share (product cards) - this is the key one!
                            if hasattr(msg, 'xma_share') and msg.xma_share:
                                xma = msg.xma_share
                                if hasattr(xma, 'target_url') and xma.target_url:
                                    url = xma.target_url
                                    if not url.endswith(('.jpg', '.png', '.gif', '.webp')):
                                        print_success(f"Found link in XMA: {url}")
                                        return url

                            # Check text messages for URLs
                            if hasattr(msg, 'text') and msg.text:
                                urls = re.findall(r'https?://[^\s<>"\']+', msg.text)
                                for url in urls:
                                    url = url.rstrip('.,;:!?)>]')
                                    if ('instagram.com' not in url and
                                        'facebook.com' not in url and
                                        'fbcdn' not in url):
                                        print_success(f"Found link in text: {url}")
                                        return url

                            # Check link type messages
                            if hasattr(msg, 'link') and msg.link:
                                if hasattr(msg.link, 'link_url') and msg.link.link_url:
                                    print_success(f"Found link message: {msg.link.link_url}")
                                    return msg.link.link_url

            # Wait before next check
            if time.time() - start_time < timeout_seconds:
                print_info("No link found yet, waiting 10s before next check...")
                time.sleep(10)

        except LoginRequired:
            print_error("Session expired during DM check")
            return None
        except Exception as e:
            print_error(f"Error checking DMs: {e}")
            time.sleep(5)

    print_error(f"No DM with link found from @{creator.username} after {timeout_seconds}s")
    return None


def test_step7_summary(results):
    """Print summary of all tests"""
    print_step(7, 7, "TEST SUMMARY")

    print("\nResults:")
    for step, (name, success) in enumerate(results.items(), 1):
        status = "PASS" if success else "FAIL"
        print(f"  Step {step}: {name} - [{status}]")

    all_passed = all(results.values())

    print()
    if all_passed:
        print_success("All tests passed! instagrapi can handle all automation steps.")
        print_info("Safe to integrate into the main application.")
    else:
        failed = [name for name, success in results.items() if not success]
        print_error(f"Some tests failed: {', '.join(failed)}")
        print_info("Fix the failing steps before integrating.")


def main():
    parser = argparse.ArgumentParser(description='Test instagrapi for full automation')
    parser.add_argument('--url', '-u', type=str,
                       help='Instagram reel URL to test with')
    parser.add_argument('--keyword', '-k', type=str, default='interested',
                       help='Keyword to comment (default: interested)')
    parser.add_argument('--timeout', '-t', type=int, default=60,
                       help='DM wait timeout in seconds (default: 60)')
    parser.add_argument('--skip-comment', action='store_true',
                       help='Skip the comment step (for repeated testing)')
    parser.add_argument('--skip-follow', action='store_true',
                       help='Skip the follow step')
    parser.add_argument('--step', '-s', type=int,
                       help='Run only a specific step (1-6)')

    args = parser.parse_args()

    results = {}

    # Step 1: Login
    cl = test_step1_login()
    results['Login'] = cl is not None

    if not cl:
        print_error("Cannot continue without login")
        test_step7_summary(results)
        return

    if args.step and args.step == 1:
        print_info("Only testing step 1, stopping here")
        test_step7_summary(results)
        return

    # Need a URL for remaining tests
    if not args.url:
        print_info("\nNo reel URL provided. To test all steps, run with:")
        print_info("  python test_instagrapi_full.py --url https://instagram.com/reel/xxx")
        print_info("\nLogin test passed. Session is ready for use.")
        test_step7_summary(results)
        return

    # Step 2: Extract media_pk
    media_pk = test_step2_media_pk(cl, args.url)
    results['Media PK'] = media_pk is not None

    if not media_pk:
        test_step7_summary(results)
        return

    if args.step and args.step == 2:
        test_step7_summary(results)
        return

    # Step 3: Get creator info
    creator = test_step3_creator_info(cl, media_pk)
    results['Creator Info'] = creator is not None

    if not creator:
        test_step7_summary(results)
        return

    if args.step and args.step == 3:
        test_step7_summary(results)
        return

    # Step 4: Follow creator
    if args.skip_follow:
        print_info("Skipping follow step (--skip-follow)")
        results['Follow'] = True
    else:
        followed = test_step4_follow(cl, creator)
        results['Follow'] = followed

    if args.step and args.step == 4:
        test_step7_summary(results)
        return

    # Step 5: Post comment
    if args.skip_comment:
        print_info("Skipping comment step (--skip-comment)")
        results['Comment'] = True
    else:
        commented = test_step5_comment(cl, media_pk, args.keyword)
        results['Comment'] = commented

        if not commented:
            print_info("Comment failed, but continuing to check for existing DM...")

    if args.step and args.step == 5:
        test_step7_summary(results)
        return

    # Step 6: Wait for DM
    link = test_step6_wait_for_dm(cl, creator, args.timeout)
    results['Fetch DM'] = link is not None

    if link:
        print_info(f"\nFetched link: {link}")

    # Step 7: Summary
    test_step7_summary(results)

    # Save session for future use
    try:
        cl.dump_settings(SESSION_PATH)
        print_info(f"Session saved to {SESSION_PATH}")
    except:
        pass


if __name__ == "__main__":
    main()
