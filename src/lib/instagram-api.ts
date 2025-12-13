import { IgApiClient } from 'instagram-private-api';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';

const COOKIES_PATH = path.join(process.cwd(), 'cookies', 'ig_session.json');

interface DMResult {
  success: boolean;
  link?: string;
  links?: string[];  // Array of ALL links from the message
  title?: string;
  creator?: string;
  error?: string;
  count?: number;  // Number of links found
}

interface PythonDMResult extends DMResult {
  retry_after?: number;
}

// Check if production mode (multiple accounts configured)
function isProductionMode(): boolean {
  const accountsDir = path.join(process.cwd(), 'cookies', 'accounts');
  return fs.existsSync(accountsDir) && fs.readdirSync(accountsDir).filter(f => f.endsWith('.json')).length > 0;
}

// Fetch DM link using Python instagrapi (can access generic_xma messages)
async function fetchDMWithPython(creatorUsername?: string): Promise<PythonDMResult> {
  return new Promise((resolve) => {
    console.log('[PYTHON] Starting Python DM fetch...');

    // Use production script if multiple accounts are configured
    const productionScript = path.join(process.cwd(), 'scripts', 'fetch_dm_link_production.py');
    const v3Script = path.join(process.cwd(), 'scripts', 'fetch_dm_link_v3.py');
    const fallbackScript = path.join(process.cwd(), 'scripts', 'fetch_dm_link.py');

    let scriptPath: string;
    if (isProductionMode() && fs.existsSync(productionScript)) {
      scriptPath = productionScript;
      console.log('[PYTHON] Using production mode with account pooling');
    } else if (fs.existsSync(v3Script)) {
      scriptPath = v3Script;
      console.log('[PYTHON] Using v3 script:', v3Script);
    } else if (fs.existsSync(fallbackScript)) {
      scriptPath = fallbackScript;
      console.log('[PYTHON] Using fallback script:', fallbackScript);
    } else {
      console.log('[PYTHON ERROR] No Python script found!');
      resolve({ success: false, error: 'Python script not found' });
      return;
    }

    // Build command arguments - pass creator username with --creator flag
    const args = [scriptPath];
    if (creatorUsername) {
      args.push('--creator', creatorUsername);
      args.push('--wait', '60'); // Wait up to 60 seconds for the DM
      console.log(`[PYTHON] Filtering DMs for creator: @${creatorUsername}`);
    }

    console.log('[PYTHON] Spawning process with args:', args.join(' '));
    const startTime = Date.now();

    // Use python3 on Linux/Docker, python on Windows
    const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';

    const pythonProcess = spawn(pythonCmd, args, {
      cwd: process.cwd(),
      env: process.env,
    });

    let stdout = '';
    let stderr = '';

    pythonProcess.stdout.on('data', (data) => {
      stdout += data.toString();
      console.log('[PYTHON STDOUT]', data.toString().trim());
    });

    pythonProcess.stderr.on('data', (data) => {
      stderr += data.toString();
      // Print each line of stderr for real-time logging
      const lines = data.toString().split('\n');
      lines.forEach((line: string) => {
        if (line.trim()) {
          console.log('[PYTHON LOG]', line);
        }
      });
    });

    pythonProcess.on('close', (code) => {
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`[PYTHON] Process exited with code ${code} after ${duration}s`);

      if (code !== 0) {
        console.error('[PYTHON ERROR] Non-zero exit code. Full stderr:', stderr);
        resolve({ success: false, error: `Python script failed with code ${code}: ${stderr.slice(-200)}` });
        return;
      }

      try {
        console.log('[PYTHON] Raw stdout:', stdout.trim());
        const result = JSON.parse(stdout.trim());
        console.log('[PYTHON] Parsed result:', JSON.stringify(result, null, 2));
        resolve(result);
      } catch (e) {
        console.error('[PYTHON ERROR] Failed to parse JSON output:', stdout);
        resolve({ success: false, error: 'Failed to parse Python script output' });
      }
    });

    pythonProcess.on('error', (err) => {
      console.error('[PYTHON ERROR] Failed to spawn process:', err);
      resolve({ success: false, error: `Failed to spawn Python: ${err.message}` });
    });

    // Timeout after 90 seconds (v3 script has internal retries and waits for DM)
    setTimeout(() => {
      console.log('[PYTHON TIMEOUT] Killing process after 90s');
      pythonProcess.kill();
      resolve({ success: false, error: 'Python script timeout after 90s' });
    }, 90000);
  });
}

// Load cookies from the browser session file
function loadBrowserCookies(): { sessionId: string; csrfToken: string; dsUserId: string } | null {
  try {
    if (!fs.existsSync(COOKIES_PATH)) {
      console.log('Cookies file not found:', COOKIES_PATH);
      return null;
    }

    const rawCookies = JSON.parse(fs.readFileSync(COOKIES_PATH, 'utf-8'));
    let sessionId = '';
    let csrfToken = '';
    let dsUserId = '';

    // Handle both formats: array of cookie objects or simple dict
    if (Array.isArray(rawCookies)) {
      // Array format from browser export
      for (const cookie of rawCookies) {
        if (cookie.name === 'sessionid') sessionId = cookie.value;
        if (cookie.name === 'csrftoken') csrfToken = cookie.value;
        if (cookie.name === 'ds_user_id') dsUserId = cookie.value;
      }
    } else {
      // Simple dict format
      sessionId = rawCookies.sessionid || '';
      csrfToken = rawCookies.csrftoken || '';
      dsUserId = rawCookies.ds_user_id || '';
    }

    if (sessionId && csrfToken && dsUserId) {
      return { sessionId, csrfToken, dsUserId };
    }

    console.log('Missing required cookies');
    return null;
  } catch (error) {
    console.error('Error loading cookies:', error);
    return null;
  }
}

// Extract links from message text
function extractLinks(text: string): string[] {
  const linkRegex = /https?:\/\/[^\s<>"']+/g;
  const matches = text.match(linkRegex) || [];

  return matches.filter(link =>
    !link.includes('instagram.com') &&
    !link.includes('facebook.com') &&
    !link.includes('fbcdn') &&
    !link.includes('cdninstagram')
  ).map(link => link.replace(/[.,;:!?\)\]>]+$/, ''));
}

// Fetch DMs using the Instagram Private API with cookies
export async function fetchDMsWithCookies(): Promise<DMResult> {
  const cookies = loadBrowserCookies();
  if (!cookies) {
    return { success: false, error: 'No valid cookies found' };
  }

  return fetchDMsWithSessionCookies(cookies.sessionId, cookies.csrfToken);
}

// Get the latest DM with a link from inbox using direct API call
export async function getLatestDMLink(): Promise<DMResult> {
  return fetchDMsWithCookies();
}

// Poll for new DM with link (wait for creator's auto-reply)
export async function waitForDMLink(timeoutMs: number = 60000, creatorUsername?: string): Promise<DMResult> {
  const startTime = Date.now();
  let pollInterval = 8000; // Check every 8 seconds to avoid rate limits
  let rateLimitedUntil = 0;
  let attemptCount = 0;

  console.log(`[waitForDMLink] Starting - timeout: ${timeoutMs/1000}s, creator: @${creatorUsername || 'any'}`);

  while (Date.now() - startTime < timeoutMs) {
    attemptCount++;
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[waitForDMLink] Attempt ${attemptCount} (elapsed: ${elapsed}s)`);

    // If rate limited, wait before trying again
    if (Date.now() < rateLimitedUntil) {
      const waitTime = rateLimitedUntil - Date.now();
      console.log(`[waitForDMLink] Rate limited, waiting ${Math.ceil(waitTime/1000)}s...`);
      await new Promise(resolve => setTimeout(resolve, Math.min(waitTime, pollInterval)));
      continue;
    }

    // Try Python instagrapi first (can access generic_xma auto-DM messages)
    console.log('[waitForDMLink] Calling Python instagrapi...');
    const pythonStartTime = Date.now();
    const pythonResult = await fetchDMWithPython(creatorUsername);
    const pythonDuration = ((Date.now() - pythonStartTime) / 1000).toFixed(1);
    console.log(`[waitForDMLink] Python call completed in ${pythonDuration}s`);

    if (pythonResult.success && (pythonResult.link || pythonResult.links)) {
      console.log('[waitForDMLink] SUCCESS! Found links via Python:', pythonResult.links || [pythonResult.link]);
      return pythonResult;
    }

    console.log('[waitForDMLink] Python result:', JSON.stringify(pythonResult));

    // Handle rate limiting
    if (pythonResult.error === 'rate_limited' && pythonResult.retry_after) {
      rateLimitedUntil = Date.now() + (pythonResult.retry_after * 1000);
      pollInterval = Math.min(pollInterval * 1.5, 30000); // Increase poll interval
      console.log(`[waitForDMLink] Rate limited, will retry in ${pythonResult.retry_after}s`);
      await new Promise(resolve => setTimeout(resolve, pollInterval));
      continue;
    }

    // Check if we should try web API fallback (only if Python had an error, not just "no DM found")
    if (pythonResult.error && !pythonResult.error.includes('No DM')) {
      console.log('[waitForDMLink] Python had error, trying web API fallback...');
      const webResult = await getLatestDMLink();

      if (webResult.success && webResult.link) {
        console.log('[waitForDMLink] SUCCESS! Found link via web API:', webResult.link);
        return webResult;
      }
      console.log('[waitForDMLink] Web API result:', JSON.stringify(webResult));
    }

    // If Python says "no DM found from creator", that's the actual result - return it
    // Don't keep retrying indefinitely
    if (pythonResult.error && pythonResult.error.includes('No DM')) {
      console.log('[waitForDMLink] No DM from creator yet, waiting before retry...');
    }

    console.log(`[waitForDMLink] No link found, waiting ${pollInterval/1000}s before next attempt...`);
    await new Promise(resolve => setTimeout(resolve, pollInterval));
  }

  const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`[waitForDMLink] TIMEOUT after ${totalTime}s and ${attemptCount} attempts`);

  return {
    success: false,
    error: `Timeout waiting for DM with link after ${totalTime}s`
  };
}

// Load all cookies and build cookie string
function loadAllCookies(): { cookieString: string; csrfToken: string } | null {
  try {
    if (!fs.existsSync(COOKIES_PATH)) {
      return null;
    }

    const rawCookies = JSON.parse(fs.readFileSync(COOKIES_PATH, 'utf-8'));
    let csrfToken = '';
    let cookieString = '';

    // Handle both formats: array of cookie objects or simple dict
    if (Array.isArray(rawCookies)) {
      // Array format from browser export
      cookieString = rawCookies
        .map((cookie: { name: string; value: string }) => {
          if (cookie.name === 'csrftoken') csrfToken = cookie.value;
          return `${cookie.name}=${cookie.value}`;
        })
        .join('; ');
    } else {
      // Simple dict format
      csrfToken = rawCookies.csrftoken || '';
      const cookiePairs: string[] = [];
      for (const [key, value] of Object.entries(rawCookies)) {
        if (value && typeof value === 'string') {
          cookiePairs.push(`${key}=${value}`);
        }
      }
      cookieString = cookiePairs.join('; ');
    }

    return csrfToken ? { cookieString, csrfToken } : null;
  } catch {
    return null;
  }
}

// Common headers for Instagram WEB API requests (www.instagram.com)
function getWebApiHeaders(cookieString: string, csrfToken: string) {
  return {
    'Cookie': cookieString,
    'X-CSRFToken': csrfToken,
    'X-IG-App-ID': '936619743392459',
    'X-IG-WWW-Claim': 'hmac.AR2-43UfYbG2ZZLxh-BQ8N0rKvpR-74z8YbQ8NdLSdD65JM5',
    'X-ASBD-ID': '129477',
    'X-Requested-With': 'XMLHttpRequest',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Origin': 'https://www.instagram.com',
    'Referer': 'https://www.instagram.com/direct/inbox/',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
  };
}

// Legacy headers (kept for reference)
function getApiHeaders(sessionId: string, csrfToken: string) {
  return {
    'Cookie': `sessionid=${sessionId}; csrftoken=${csrfToken}`,
    'X-CSRFToken': csrfToken,
    'X-IG-App-ID': '936619743392459',
    'X-IG-WWW-Claim': '0',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Origin': 'https://www.instagram.com',
    'Referer': 'https://www.instagram.com/',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-site',
  };
}

// Extract link from a single message item
function extractLinkFromItem(item: any): string | null {
  // Check text messages
  if (item.text) {
    const links = extractLinks(item.text);
    if (links.length > 0) return links[0];
  }

  // Check link type messages (item.link.text is the main URL in link items)
  if (item.link) {
    // First check link.text which contains the main URL
    if (item.link.text) {
      const links = extractLinks(item.link.text);
      if (links.length > 0) return links[0];
    }
    // Also check link_context properties
    const linkUrl = item.link.link_context?.link_url || item.link.link_url || item.link.url;
    if (linkUrl) {
      const links = extractLinks(linkUrl);
      if (links.length > 0) return links[0];
    }
  }

  // Check media share captions
  if (item.media_share && item.media_share.caption && item.media_share.caption.text) {
    const links = extractLinks(item.media_share.caption.text);
    if (links.length > 0) return links[0];
  }

  // Check clip (reel) shares
  if (item.clip && item.clip.clip && item.clip.clip.caption && item.clip.clip.caption.text) {
    const links = extractLinks(item.clip.clip.caption.text);
    if (links.length > 0) return links[0];
  }

  // Check story shares
  if (item.story_share && item.story_share.text) {
    const links = extractLinks(item.story_share.text);
    if (links.length > 0) return links[0];
  }

  return null;
}

// Fetch messages from a specific thread
async function fetchThreadMessages(threadId: string, sessionId: string, csrfToken: string): Promise<string | null> {
  try {
    console.log(`Fetching messages from thread ${threadId}...`);

    const response = await fetch(`https://i.instagram.com/api/v1/direct_v2/threads/${threadId}/`, {
      headers: getApiHeaders(sessionId, csrfToken)
    });

    if (!response.ok) {
      console.log(`Thread fetch failed: ${response.status}`);
      return null;
    }

    const data = await response.json();

    if (data.thread && data.thread.items) {
      console.log(`Thread has ${data.thread.items.length} messages`);

      // Check each message for links (most recent first)
      for (const item of data.thread.items) {
        const link = extractLinkFromItem(item);
        if (link) {
          console.log('Found link in thread message:', link);
          return link;
        }
      }
    }

    return null;
  } catch (error) {
    console.error('Error fetching thread:', error);
    return null;
  }
}

// Fetch messages from a specific thread using WEB API
async function fetchThreadMessagesWeb(threadId: string, cookieString: string, csrfToken: string): Promise<string | null> {
  try {
    console.log(`Fetching messages from thread ${threadId}...`);

    const response = await fetch(`https://www.instagram.com/api/v1/direct_v2/threads/${threadId}/`, {
      headers: getWebApiHeaders(cookieString, csrfToken)
    });

    if (!response.ok) {
      console.log(`Thread fetch failed: ${response.status}`);
      return null;
    }

    const data = await response.json();

    if (data.thread && data.thread.items) {
      console.log(`Thread has ${data.thread.items.length} messages`);

      // Check each message for links (most recent first)
      for (const item of data.thread.items) {
        const link = extractLinkFromItem(item);
        if (link) {
          console.log('Found link in thread message:', link);
          return link;
        }
      }
    }

    return null;
  } catch (error) {
    console.error('Error fetching thread:', error);
    return null;
  }
}

// Use existing cookies to make API calls directly (WEB API version - working)
export async function fetchDMsWithSessionCookies(sessionId: string, csrfToken: string): Promise<DMResult> {
  try {
    console.log('Fetching DMs using WEB API...');

    // Load all cookies for the full cookie string
    const allCookies = loadAllCookies();
    if (!allCookies) {
      return { success: false, error: 'Could not load all cookies' };
    }

    // Use WEB API endpoint (www.instagram.com) instead of mobile API (i.instagram.com)
    const response = await fetch('https://www.instagram.com/api/v1/direct_v2/inbox/', {
      headers: getWebApiHeaders(allCookies.cookieString, allCookies.csrfToken)
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.error(`Inbox API failed: ${response.status}`, errorText.slice(0, 200));
      throw new Error(`API request failed: ${response.status}`);
    }

    const data = await response.json();
    console.log('Inbox API response received');

    // Parse the inbox response for links
    if (data.inbox && data.inbox.threads) {
      console.log(`Found ${data.inbox.threads.length} threads in inbox`);

      // Check the first 5 threads (most recent conversations)
      for (const thread of data.inbox.threads.slice(0, 5)) {
        const threadTitle = thread.thread_title || thread.users?.[0]?.username || 'Unknown';
        console.log(`Checking thread: ${threadTitle}`);

        // First check items included in inbox response
        if (thread.items && thread.items.length > 0) {
          for (const item of thread.items) {
            const link = extractLinkFromItem(item);
            if (link) {
              console.log('Found link in inbox thread:', link);
              return { success: true, link };
            }
          }
        }

        // If no link found in preview, fetch full thread using WEB API
        if (thread.thread_id) {
          const threadLink = await fetchThreadMessagesWeb(
            thread.thread_id,
            allCookies.cookieString,
            allCookies.csrfToken
          );
          if (threadLink) {
            return { success: true, link: threadLink };
          }
        }
      }
    }

    return {
      success: false,
      error: 'No link found in inbox'
    };

  } catch (error) {
    console.error('Cookie-based API error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch DMs with cookies'
    };
  }
}
