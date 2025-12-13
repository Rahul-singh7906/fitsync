#!/usr/bin/env python3
"""
Fetch the latest product links from Instagram DMs using instagrapi.
This version filters by creator username to ensure correct DM matching.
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
    from instagrapi.exceptions import LoginRequired, ChallengeRequired, RateLimitError, ClientError
except ImportError:
    print(json.dumps({"success": False, "error": "instagrapi not installed"}))
    sys.exit(1)

# Browser cookies file
COOKIES_PATH = Path(__file__).parent.parent / "cookies" / "ig_session.json"


def extract_links_from_xma(xma_data):
    """Extract ALL product links from generic_xma data"""
    links = []

    if not xma_data:
        return links

    for xma in xma_data:
        # Primary: target_url (the actual product/affiliate link)
        if 'target_url' in xma and xma['target_url']:
            url = xma['target_url']
            # Skip image-only URLs
            if not url.endswith(('.jpg', '.png', '.gif', '.webp')):
                links.append({
                    'url': url,
                    'title': xma.get('title_text', ''),
                    'subtitle': xma.get('subtitle_text', ''),
                    'source': 'target_url'
                })

    return links


def extract_urls_from_text(text):
    """Extract all URLs from text"""
    if not text:
        return []

    urls = re.findall(r'https?://[^\s<>"\']+', text)
    # Filter out Instagram/Facebook URLs and clean trailing punctuation
    filtered = []
    for url in urls:
        # Remove trailing punctuation
        url = url.rstrip('.,;:!?)>]')
        if ('instagram.com' not in url and
            'facebook.com' not in url and
            'fbcdn' not in url and
            'cdninstagram' not in url):
            filtered.append(url)
    return filtered


def make_request_with_retry(cl, endpoint, params, max_retries=3):
    """Make API request with exponential backoff retry"""
    for attempt in range(max_retries):
        try:
            if attempt > 0:
                wait_time = (2 ** attempt) + random.uniform(0, 1)
                time.sleep(wait_time)

            return cl.private_request(endpoint, params=params)
        except Exception as e:
            error_str = str(e)
            if 'too many 500 error' in error_str or 'rate limit' in error_str.lower():
                if attempt < max_retries - 1:
                    continue
            raise e
    return None


def get_client():
    """
    Get an authenticated Instagram client using browser cookies.
    Simple approach - just use cookies directly without extra verification.
    """
    if not COOKIES_PATH.exists():
        return None, "Cookies file not found"

    try:
        with open(COOKIES_PATH, 'r') as f:
            raw_cookies = json.load(f)

        # Handle both formats: array of cookie objects or simple dict
        if isinstance(raw_cookies, list):
            cookies = {}
            for cookie in raw_cookies:
                name = cookie.get('name', '')
                value = cookie.get('value', '')
                if name and value:
                    cookies[name] = value
        else:
            cookies = raw_cookies

        sessionid = cookies.get('sessionid', '')
        csrftoken = cookies.get('csrftoken', '')
        ds_user_id = cookies.get('ds_user_id', '')

        if not sessionid:
            return None, "No sessionid in cookies"

        cl = Client()
        cl.delay_range = [2, 5]

        # Set up the session from browser cookies
        # This approach works for DM access without triggering extra API calls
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

        # Don't call login_by_sessionid - it makes unnecessary API calls
        # Just setting the settings is enough for DM access
        return cl, None

    except Exception as e:
        return None, str(e)


def username_matches(thread_username, target_creator):
    """
    Check if the thread username matches the target creator.
    Case-insensitive comparison.
    """
    if not target_creator:
        return True  # No filter specified, accept all

    # Normalize both usernames (lowercase, strip whitespace)
    thread_user = thread_username.lower().strip()
    target_user = target_creator.lower().strip()

    # Remove @ if present
    if target_user.startswith('@'):
        target_user = target_user[1:]
    if thread_user.startswith('@'):
        thread_user = thread_user[1:]

    return thread_user == target_user


def fetch_dm_links(target_creator=None, max_wait_time=60):
    """
    Fetch ALL product links from DMs sent by a specific creator.

    Args:
        target_creator: Username of the creator whose DM we're looking for.
                       If None, returns the first DM with links (legacy behavior).
        max_wait_time: Maximum time to wait for the DM (in seconds).

    Returns:
        Dict with success status and links from the matching creator's DM.
    """
    try:
        # Get authenticated client
        cl, error = get_client()

        if error:
            return {"success": False, "error": error}

        if not cl:
            return {"success": False, "error": "Could not authenticate. Please update browser cookies."}

        # Add initial delay to avoid rate limits
        time.sleep(random.uniform(1, 2))

        start_time = time.time()
        check_count = 0
        max_checks = max(1, max_wait_time // 10)  # Check every ~10 seconds

        while check_count < max_checks:
            check_count += 1
            elapsed = time.time() - start_time

            if check_count > 1:
                print(f"Check #{check_count} for DM from @{target_creator} (elapsed: {int(elapsed)}s)", file=sys.stderr)
                time.sleep(random.uniform(8, 12))  # Wait before next check

            try:
                result = make_request_with_retry(
                    cl,
                    "direct_v2/inbox/",
                    {"limit": 10, "thread_message_limit": 10}
                )

                if not result or "inbox" not in result or "threads" not in result["inbox"]:
                    continue

                threads = result["inbox"]["threads"]

                for thread in threads[:10]:  # Check more threads
                    thread_username = thread.get("users", [{}])[0].get("username", "Unknown")
                    thread_id = thread.get("thread_id")

                    # IMPORTANT: Only process DMs from the target creator
                    if target_creator and not username_matches(thread_username, target_creator):
                        continue  # Skip DMs from other users

                    print(f"Found thread from @{thread_username} (target: @{target_creator})", file=sys.stderr)

                    # Check items in thread preview first
                    items = thread.get("items", [])

                    for item in items:
                        item_type = item.get('item_type')

                        # Check generic_xma messages (auto-DM product cards)
                        if item_type == 'generic_xma' and 'generic_xma' in item:
                            links = extract_links_from_xma(item['generic_xma'])
                            if links:
                                # Return ALL links from this message
                                return {
                                    "success": True,
                                    "links": [l['url'] for l in links],
                                    "link": links[0]['url'],  # Keep backward compatibility
                                    "title": links[0].get('title', ''),
                                    "creator": thread_username,
                                    "source": "generic_xma",
                                    "count": len(links),
                                    "verified": True  # Verified sender matches target
                                }

                        # Check text messages for URLs
                        if item_type == 'text' and item.get('text'):
                            urls = extract_urls_from_text(item['text'])
                            if urls:
                                return {
                                    "success": True,
                                    "links": urls,
                                    "link": urls[0],
                                    "creator": thread_username,
                                    "source": "text",
                                    "count": len(urls),
                                    "verified": True
                                }

                    # Fetch full thread if no link found in preview
                    if thread_id:
                        time.sleep(random.uniform(1, 2))
                        try:
                            thread_result = make_request_with_retry(
                                cl,
                                f"direct_v2/threads/{thread_id}/",
                                {"limit": 10}
                            )

                            if thread_result and "thread" in thread_result and "items" in thread_result["thread"]:
                                for item in thread_result["thread"]["items"]:
                                    item_type = item.get('item_type')

                                    if item_type == 'generic_xma' and 'generic_xma' in item:
                                        links = extract_links_from_xma(item['generic_xma'])
                                        if links:
                                            return {
                                                "success": True,
                                                "links": [l['url'] for l in links],
                                                "link": links[0]['url'],
                                                "title": links[0].get('title', ''),
                                                "creator": thread_username,
                                                "source": "generic_xma",
                                                "count": len(links),
                                                "verified": True
                                            }

                                    if item_type == 'text' and item.get('text'):
                                        urls = extract_urls_from_text(item['text'])
                                        if urls:
                                            return {
                                                "success": True,
                                                "links": urls,
                                                "link": urls[0],
                                                "creator": thread_username,
                                                "source": "text",
                                                "count": len(urls),
                                                "verified": True
                                            }

                                    if item_type == 'link' and item.get('link'):
                                        link_text = item['link'].get('text', '')
                                        urls = extract_urls_from_text(link_text)
                                        if urls:
                                            return {
                                                "success": True,
                                                "links": urls,
                                                "link": urls[0],
                                                "creator": thread_username,
                                                "source": "link",
                                                "count": len(urls),
                                                "verified": True
                                            }

                        except Exception:
                            continue

            except Exception as e:
                error_str = str(e)
                if 'too many 500 error' in error_str or 'rate limit' in error_str.lower():
                    if check_count < max_checks:
                        time.sleep(30)  # Wait longer on rate limit
                        continue
                    return {"success": False, "error": "rate_limited", "retry_after": 60}

        if target_creator:
            return {"success": False, "error": f"No DM with product link found from @{target_creator}"}
        return {"success": False, "error": "No product link found in DMs"}

    except LoginRequired:
        return {"success": False, "error": "session_expired"}
    except ChallengeRequired:
        return {"success": False, "error": "challenge_required"}
    except Exception as e:
        return {"success": False, "error": str(e)}


if __name__ == "__main__":
    # Parse command line arguments
    parser = argparse.ArgumentParser(description='Fetch DM links from a specific Instagram creator')
    parser.add_argument('--creator', '-c', type=str, help='Creator username to filter DMs by')
    parser.add_argument('--wait', '-w', type=int, default=60, help='Max wait time in seconds (default: 60)')

    args = parser.parse_args()

    result = fetch_dm_links(target_creator=args.creator, max_wait_time=args.wait)
    print(json.dumps(result))
