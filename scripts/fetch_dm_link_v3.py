#!/usr/bin/env python3
"""
Fetch the latest product links from Instagram DMs using instagrapi.
This version returns ALL links from the latest message.
"""

import sys
import json
import time
import random
import re
from pathlib import Path
from urllib.parse import unquote, urlparse, parse_qs

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

try:
    from instagrapi import Client
    from instagrapi.exceptions import LoginRequired, ChallengeRequired, RateLimitError
except ImportError:
    print(json.dumps({"success": False, "error": "instagrapi not installed"}))
    sys.exit(1)

SESSION_PATH = Path(__file__).parent.parent / "cookies" / "ig_instagrapi_session.json"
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


def fetch_dm_links():
    """
    Fetch ALL product links from the latest DM message.
    Returns an array of links instead of just one.
    """
    try:
        cl = Client()
        cl.delay_range = [2, 5]

        if not SESSION_PATH.exists():
            return {"success": False, "error": "No session file found"}

        cl.load_settings(SESSION_PATH)

        # Add initial delay to avoid rate limits
        time.sleep(random.uniform(1, 2))

        try:
            result = make_request_with_retry(
                cl,
                "direct_v2/inbox/",
                {"limit": 5, "thread_message_limit": 5}
            )

            if not result or "inbox" not in result or "threads" not in result["inbox"]:
                return {"success": False, "error": "No inbox data"}

            threads = result["inbox"]["threads"]

            for thread in threads[:3]:
                thread_username = thread.get("users", [{}])[0].get("username", "Unknown")
                thread_id = thread.get("thread_id")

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
                                "count": len(links)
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
                                "count": len(urls)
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
                                            "count": len(links)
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
                                            "count": len(urls)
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
                                            "count": len(urls)
                                        }

                    except Exception:
                        continue

            return {"success": False, "error": "No product link found in DMs"}

        except Exception as e:
            error_str = str(e)
            if 'too many 500 error' in error_str or 'rate limit' in error_str.lower():
                return {"success": False, "error": "rate_limited", "retry_after": 60}
            return {"success": False, "error": f"API error: {error_str}"}

    except LoginRequired:
        return {"success": False, "error": "session_expired"}
    except ChallengeRequired:
        return {"success": False, "error": "challenge_required"}
    except Exception as e:
        return {"success": False, "error": str(e)}


if __name__ == "__main__":
    result = fetch_dm_links()
    print(json.dumps(result))
