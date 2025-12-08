#!/usr/bin/env python3
"""
Production-ready DM link fetcher with multi-account support.
Uses account pooling to avoid rate limits at scale.
"""

import sys
import json
import time
import random
import os
from pathlib import Path
from datetime import datetime, timedelta

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

try:
    from instagrapi import Client
    from instagrapi.exceptions import LoginRequired, ChallengeRequired, RateLimitError
except ImportError:
    print(json.dumps({"success": False, "error": "instagrapi not installed"}))
    sys.exit(1)

# Directory containing all account sessions
SESSIONS_DIR = Path(__file__).parent.parent / "cookies" / "accounts"
ACCOUNT_STATUS_FILE = Path(__file__).parent.parent / "cookies" / "account_status.json"

# Rate limit tracking per account
# Format: {"account_id": {"rate_limited_until": timestamp, "request_count": 0, "last_request": timestamp}}
account_status = {}


def load_account_status():
    """Load account status from file"""
    global account_status
    if ACCOUNT_STATUS_FILE.exists():
        try:
            with open(ACCOUNT_STATUS_FILE, 'r') as f:
                account_status = json.load(f)
        except:
            account_status = {}


def save_account_status():
    """Save account status to file"""
    ACCOUNT_STATUS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(ACCOUNT_STATUS_FILE, 'w') as f:
        json.dump(account_status, f, indent=2)


def get_available_accounts():
    """Get list of available account session files"""
    if not SESSIONS_DIR.exists():
        # Fall back to single account
        single_session = Path(__file__).parent.parent / "cookies" / "ig_instagrapi_session.json"
        if single_session.exists():
            return [single_session]
        return []

    sessions = list(SESSIONS_DIR.glob("*.json"))
    return sessions


def is_account_available(account_id):
    """Check if account is available (not rate limited)"""
    if account_id not in account_status:
        return True

    status = account_status[account_id]

    # Check if rate limit has expired
    if "rate_limited_until" in status:
        if datetime.now().timestamp() < status["rate_limited_until"]:
            return False

    # Check request frequency (max 10 requests per minute per account)
    if "last_request" in status and "request_count" in status:
        time_since_last = datetime.now().timestamp() - status["last_request"]
        if time_since_last < 60 and status["request_count"] >= 10:
            return False
        # Reset count if more than a minute has passed
        if time_since_last >= 60:
            status["request_count"] = 0

    return True


def mark_account_used(account_id):
    """Mark account as used"""
    if account_id not in account_status:
        account_status[account_id] = {}

    now = datetime.now().timestamp()
    status = account_status[account_id]

    # Reset count if more than a minute since last request
    if "last_request" in status and now - status["last_request"] >= 60:
        status["request_count"] = 0

    status["last_request"] = now
    status["request_count"] = status.get("request_count", 0) + 1
    save_account_status()


def mark_account_rate_limited(account_id, duration_seconds=300):
    """Mark account as rate limited"""
    if account_id not in account_status:
        account_status[account_id] = {}

    account_status[account_id]["rate_limited_until"] = datetime.now().timestamp() + duration_seconds
    save_account_status()


def select_best_account():
    """Select the best available account"""
    accounts = get_available_accounts()

    if not accounts:
        return None

    load_account_status()

    # Filter available accounts
    available = []
    for acc_path in accounts:
        acc_id = acc_path.stem
        if is_account_available(acc_id):
            available.append(acc_path)

    if not available:
        # All accounts rate limited, return the one that will be available soonest
        soonest = None
        soonest_time = float('inf')
        for acc_path in accounts:
            acc_id = acc_path.stem
            if acc_id in account_status and "rate_limited_until" in account_status[acc_id]:
                if account_status[acc_id]["rate_limited_until"] < soonest_time:
                    soonest_time = account_status[acc_id]["rate_limited_until"]
                    soonest = acc_path
        return soonest

    # Pick random available account (load balancing)
    return random.choice(available)


def extract_links_from_xma(xma_data):
    """Extract product links from generic_xma data"""
    links = []

    if not xma_data:
        return links

    for xma in xma_data:
        if 'target_url' in xma and xma['target_url']:
            url = xma['target_url']
            if not url.endswith(('.jpg', '.png', '.gif', '.webp')):
                links.append({
                    'url': url,
                    'title': xma.get('title_text', ''),
                    'subtitle': xma.get('subtitle_text', ''),
                    'source': 'target_url'
                })

    return links


def fetch_dm_with_account(session_path):
    """Fetch DM using specific account session"""
    account_id = session_path.stem

    try:
        cl = Client()
        cl.delay_range = [2, 4]  # Random delay between requests
        cl.load_settings(session_path)

        # Add jitter to avoid detection
        time.sleep(random.uniform(1, 3))

        mark_account_used(account_id)

        result = cl.private_request(
            "direct_v2/inbox/",
            params={"limit": 5, "thread_message_limit": 3}
        )

        if "inbox" not in result or "threads" not in result["inbox"]:
            return {"success": False, "error": "No inbox data"}

        threads = result["inbox"]["threads"]

        for thread in threads[:3]:
            thread_username = thread.get("users", [{}])[0].get("username", "Unknown")
            items = thread.get("items", [])

            for item in items:
                item_type = item.get('item_type')

                if item_type == 'generic_xma' and 'generic_xma' in item:
                    links = extract_links_from_xma(item['generic_xma'])
                    if links:
                        link = links[0]
                        return {
                            "success": True,
                            "link": link['url'],
                            "title": link.get('title', ''),
                            "creator": thread_username,
                            "source": "generic_xma",
                            "account_used": account_id
                        }

                # Check text messages
                if item_type == 'text' and item.get('text'):
                    import re
                    urls = re.findall(r'https?://[^\s<>"\']+', item['text'])
                    for url in urls:
                        if ('instagram.com' not in url and
                            'facebook.com' not in url and
                            'fbcdn' not in url):
                            return {
                                "success": True,
                                "link": url,
                                "creator": thread_username,
                                "source": "text",
                                "account_used": account_id
                            }

        return {"success": False, "error": "No product link found"}

    except Exception as e:
        error_str = str(e)
        if 'too many 500 error' in error_str or 'rate limit' in error_str.lower():
            mark_account_rate_limited(account_id, 300)  # 5 minute cooldown
            return {
                "success": False,
                "error": "rate_limited",
                "account": account_id,
                "retry_after": 300
            }
        return {"success": False, "error": error_str}


def fetch_dm_link_production():
    """
    Production DM fetcher with account rotation.
    """
    session_path = select_best_account()

    if not session_path:
        return {"success": False, "error": "No account sessions configured"}

    if not session_path.exists():
        return {"success": False, "error": "Session file not found"}

    account_id = session_path.stem

    # Check if selected account is rate limited
    load_account_status()
    if not is_account_available(account_id):
        wait_time = 0
        if account_id in account_status and "rate_limited_until" in account_status[account_id]:
            wait_time = int(account_status[account_id]["rate_limited_until"] - datetime.now().timestamp())
        return {
            "success": False,
            "error": "all_accounts_rate_limited",
            "retry_after": max(wait_time, 60)
        }

    return fetch_dm_with_account(session_path)


if __name__ == "__main__":
    result = fetch_dm_link_production()
    print(json.dumps(result))
