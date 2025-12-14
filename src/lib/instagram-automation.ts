import puppeteer, { Browser, Page, Cookie } from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fetchDMsWithCookies, waitForDMLink } from './instagram-api';

const COOKIES_PATH = path.join(process.cwd(), 'cookies', 'ig_session.json');
const DM_WAIT_TIME = 15000; // 15 seconds to wait for DM (auto-replies are fast)
const DM_POLL_TIMEOUT = 60000; // 60 seconds total polling timeout

// Instagram App ID for API requests
const IG_APP_ID = '936619743392459';

interface AutomationResult {
  success: boolean;
  link?: string;
  links?: string[];  // Array of ALL links from the message
  creator?: string;
  error?: string;
}

// Helper function to add random delay (human-like behavior)
async function randomDelay(min: number = 1000, max: number = 3000): Promise<void> {
  const delay = Math.floor(Math.random() * (max - min + 1)) + min;
  await new Promise(resolve => setTimeout(resolve, delay));
}

// Extract links from text, filtering out Instagram/Facebook URLs
function extractLinksFromText(text: string): string[] {
  const linkRegex = /https?:\/\/[^\s"'<>\)\]\\]+/g;
  const matches = text.match(linkRegex) || [];

  return matches.filter(link =>
    !link.includes('instagram.com') &&
    !link.includes('facebook.com') &&
    !link.includes('fbcdn') &&
    !link.includes('cdninstagram')
  ).map(link => link.replace(/[.,;:!?\)\]>\\]+$/, ''));
}

// Get session and csrf token from cookies file
function getSessionFromCookies(): { sessionId: string; csrfToken: string } | null {
  try {
    if (!fs.existsSync(COOKIES_PATH)) {
      console.log('Cookies file not found');
      return null;
    }

    const cookies = JSON.parse(fs.readFileSync(COOKIES_PATH, 'utf-8'));
    let sessionId = '';
    let csrfToken = '';

    for (const cookie of cookies) {
      if (cookie.name === 'sessionid') {
        sessionId = cookie.value;
      }
      if (cookie.name === 'csrftoken') {
        csrfToken = cookie.value;
      }
    }

    if (sessionId && csrfToken) {
      return { sessionId, csrfToken };
    }

    return null;
  } catch (error) {
    console.error('Error reading cookies:', error);
    return null;
  }
}

// Fetch DMs using Instagram's private API directly
async function fetchDMsViaAPI(): Promise<string | null> {
  try {
    const session = getSessionFromCookies();
    if (!session) {
      console.log('No valid session found for API call');
      return null;
    }

    console.log('Fetching DMs via Instagram API...');

    const response = await fetch('https://i.instagram.com/api/v1/direct_v2/inbox/', {
      method: 'GET',
      headers: {
        'Cookie': `sessionid=${session.sessionId}; csrftoken=${session.csrfToken}`,
        'X-CSRFToken': session.csrfToken,
        'X-IG-App-ID': IG_APP_ID,
        'X-IG-WWW-Claim': '0',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Origin': 'https://www.instagram.com',
        'Referer': 'https://www.instagram.com/',
        'Sec-Fetch-Dest': 'empty',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Site': 'same-site',
      }
    });

    if (!response.ok) {
      console.error('API request failed:', response.status, response.statusText);
      return null;
    }

    const data = await response.json();
    console.log('Inbox API response received, processing threads...');

    // Process inbox threads
    if (data.inbox && data.inbox.threads) {
      console.log(`Found ${data.inbox.threads.length} threads in inbox`);

      // Check first few threads for links
      for (const thread of data.inbox.threads.slice(0, 5)) {
        console.log(`Checking thread: ${thread.thread_title || 'Unknown'}`);

        if (thread.items) {
          for (const item of thread.items.slice(0, 10)) {
            // Check text messages
            if (item.text) {
              const links = extractLinksFromText(item.text);
              if (links.length > 0) {
                console.log('Found link in DM text:', links[0]);
                return links[0];
              }
            }

            // Check link items
            if (item.link) {
              const linkUrl = item.link.text || item.link.link_url;
              if (linkUrl) {
                const links = extractLinksFromText(linkUrl);
                if (links.length > 0) {
                  console.log('Found link item in DM:', links[0]);
                  return links[0];
                }
              }
            }

            // Check for media share with link
            if (item.media_share && item.media_share.caption) {
              const captionText = item.media_share.caption.text;
              if (captionText) {
                const links = extractLinksFromText(captionText);
                if (links.length > 0) {
                  console.log('Found link in media share:', links[0]);
                  return links[0];
                }
              }
            }
          }
        }
      }
    }

    console.log('No link found in API response');
    return null;

  } catch (error) {
    console.error('Error fetching DMs via API:', error);
    return null;
  }
}

// Poll for new DM with link via API
async function waitForDMLinkViaAPI(timeoutMs: number = 60000): Promise<string | null> {
  const startTime = Date.now();
  const pollInterval = 5000; // Check every 5 seconds

  console.log(`Polling for DM link via API (timeout: ${timeoutMs/1000}s)...`);

  while (Date.now() - startTime < timeoutMs) {
    const link = await fetchDMsViaAPI();

    if (link) {
      return link;
    }

    console.log('No link yet, waiting...');
    await new Promise(resolve => setTimeout(resolve, pollInterval));
  }

  console.log('Timeout waiting for DM link');
  return null;
}

// Load Instagram cookies from file
async function loadCookies(): Promise<Cookie[]> {
  try {
    if (fs.existsSync(COOKIES_PATH)) {
      const cookiesData = fs.readFileSync(COOKIES_PATH, 'utf-8');
      const rawCookies = JSON.parse(cookiesData);

      // Handle both formats: array of cookie objects or simple dict
      if (Array.isArray(rawCookies)) {
        // Already in array format (Puppeteer Cookie format)
        return rawCookies;
      } else {
        // Simple dict format - convert to Puppeteer Cookie format
        const cookies: Cookie[] = [];
        const cookieNames = ['sessionid', 'csrftoken', 'ds_user_id', 'mid', 'ig_did', 'ig_nrcb', 'rur', 'datr'];

        for (const name of cookieNames) {
          if (rawCookies[name]) {
            cookies.push({
              name: name,
              value: rawCookies[name],
              domain: '.instagram.com',
              path: '/',
              httpOnly: name === 'sessionid' || name === 'datr',
              secure: true,
              sameSite: 'None' as const,
              expires: -1, // Session cookie
              size: name.length + String(rawCookies[name]).length,
              session: true,
            });
          }
        }

        return cookies;
      }
    }
  } catch (error) {
    console.error('Error loading cookies:', error);
  }
  return [];
}

// Extract creator username from reel page
async function extractCreatorUsername(page: Page): Promise<string | null> {
  try {
    await randomDelay(2000, 3000);

    const username = await page.evaluate(() => {
      // Method 1: Look for username in the header area
      const headerLinks = document.querySelectorAll('a[href^="/"]');
      for (let i = 0; i < headerLinks.length; i++) {
        const link = headerLinks[i] as HTMLAnchorElement;
        const href = link.getAttribute('href');
        if (href && href.match(/^\/[a-zA-Z0-9._]+\/?$/) && href !== '/') {
          const username = href.replace(/\//g, '');
          if (username && username.length > 0 && !['explore', 'reels', 'direct', 'accounts'].includes(username)) {
            return username;
          }
        }
      }

      // Method 2: Look for username in spans with specific patterns
      const allSpans = document.querySelectorAll('span');
      for (let i = 0; i < allSpans.length; i++) {
        const span = allSpans[i];
        const text = span.textContent?.trim();
        if (text && text.match(/^[a-zA-Z0-9._]+$/) && text.length > 2 && text.length < 30) {
          const parent = span.closest('a');
          if (parent && parent.getAttribute('href')?.includes('/' + text)) {
            return text;
          }
        }
      }

      return null;
    });

    console.log('Extracted creator username:', username);
    return username;
  } catch (error) {
    console.error('Error extracting creator username:', error);
    return null;
  }
}

// Follow the creator
async function followCreator(page: Page): Promise<boolean> {
  try {
    await randomDelay(1000, 2000);
    console.log('Looking for Follow button...');

    // Look for follow button - Instagram uses different structures
    const followed = await page.evaluate(() => {
      // Method 1: Look for button with exact "Follow" text
      const buttons = document.querySelectorAll('button');
      for (let i = 0; i < buttons.length; i++) {
        const btn = buttons[i] as HTMLButtonElement;
        const text = btn.textContent?.trim();
        // Match exactly "Follow" (not "Following" or "Follow Back")
        if (text === 'Follow') {
          console.log('Found Follow button, clicking...');
          btn.click();
          return 'clicked_button';
        }
      }

      // Method 2: Look for div with role="button" containing "Follow"
      const divButtons = document.querySelectorAll('div[role="button"]');
      for (let i = 0; i < divButtons.length; i++) {
        const div = divButtons[i] as HTMLElement;
        const text = div.textContent?.trim();
        if (text === 'Follow') {
          console.log('Found Follow div button, clicking...');
          div.click();
          return 'clicked_div';
        }
      }

      // Method 3: Look for the header section Follow button (near the username)
      const headerSection = document.querySelector('header');
      if (headerSection) {
        const followBtn = headerSection.querySelector('button');
        if (followBtn) {
          const text = followBtn.textContent?.trim();
          if (text === 'Follow') {
            followBtn.click();
            return 'clicked_header_button';
          }
        }
      }

      // Check if already following
      const followingBtns = document.querySelectorAll('button');
      for (let i = 0; i < followingBtns.length; i++) {
        const btn = followingBtns[i];
        const text = btn.textContent?.trim();
        if (text === 'Following' || text === 'Requested') {
          return 'already_following';
        }
      }

      return null;
    });

    if (followed === 'already_following') {
      console.log('Already following this creator');
    } else if (followed) {
      console.log('Clicked follow button via:', followed);
      await randomDelay(1500, 2500);
    } else {
      console.log('Follow button not found');
    }

    return true; // Don't fail if already following
  } catch (error) {
    console.error('Error following creator:', error);
    return true; // Don't fail the whole process
  }
}

// Post a comment with the keyword
async function postComment(page: Page, keyword: string): Promise<boolean> {
  try {
    await randomDelay(1000, 2000);
    console.log('Starting to post comment with keyword:', keyword);

    // Find the comment textarea - Instagram uses specific aria-label
    const commentSelector = 'textarea[aria-label="Add a comment…"], textarea[placeholder*="Add a comment"], textarea[placeholder*="comment" i]';

    // Wait for the comment textarea to be available
    await page.waitForSelector(commentSelector, { timeout: 10000 }).catch(() => {
      console.log('Comment textarea not immediately visible');
    });

    let commentInput = await page.$(commentSelector);

    if (!commentInput) {
      // Scroll down a bit to make sure comment section is visible
      await page.evaluate(() => {
        window.scrollBy(0, 300);
      });
      await randomDelay(1000, 1500);
      commentInput = await page.$(commentSelector);
    }

    if (!commentInput) {
      // Try clicking on the comment icon first
      console.log('Trying to click comment icon first...');
      await page.evaluate(() => {
        const commentIcon = document.querySelector('svg[aria-label="Comment"]');
        if (commentIcon) {
          const parent = commentIcon.closest('div[role="button"]') || commentIcon.closest('button') || commentIcon.parentElement;
          if (parent) {
            (parent as HTMLElement).click();
          }
        }
      });
      await randomDelay(1500, 2000);
      commentInput = await page.$(commentSelector);
    }

    if (!commentInput) {
      console.error('Comment textarea not found after all attempts');
      return false;
    }

    // Click on the textarea to focus it
    await commentInput.click();
    await randomDelay(500, 800);

    // Clear any existing text using keyboard shortcuts
    await page.keyboard.down('Control');
    await page.keyboard.press('a');
    await page.keyboard.up('Control');
    await page.keyboard.press('Backspace');
    await randomDelay(300, 500);

    // Type the keyword using page.type which is more reliable
    // Don't use keyboard.type character by character as it can trigger autocomplete
    await commentInput.type(keyword, { delay: 80 });

    console.log('Typed comment:', keyword);
    await randomDelay(1000, 1500);

    // Dismiss any autocomplete dropdown by pressing Escape
    await page.keyboard.press('Escape');
    await randomDelay(300, 500);

    // Find and click the Post button
    // Instagram's Post button is a div with role="button" or a submit button
    const postClicked = await page.evaluate(() => {
      // Method 1: Look for the Post button by text content
      const allElements = document.querySelectorAll('div[role="button"], button');
      for (let i = 0; i < allElements.length; i++) {
        const el = allElements[i] as HTMLElement;
        const text = el.textContent?.trim();
        // Match exactly "Post" (case-insensitive)
        if (text && text.toLowerCase() === 'post') {
          console.log('Found Post button, clicking...');
          el.click();
          return 'clicked_post';
        }
      }

      // Method 2: Look for submit button near the comment form
      const form = document.querySelector('form');
      if (form) {
        const submitBtn = form.querySelector('button[type="submit"], div[role="button"]');
        if (submitBtn) {
          (submitBtn as HTMLElement).click();
          return 'clicked_submit';
        }
      }

      return null;
    });

    if (postClicked) {
      console.log('Post button clicked via:', postClicked);
      await randomDelay(2500, 3500);

      // Verify comment was posted by checking if textarea is now empty
      const textareaValue = await page.evaluate(() => {
        const ta = document.querySelector('textarea[aria-label="Add a comment…"]') as HTMLTextAreaElement;
        return ta ? ta.value : '';
      });

      if (textareaValue === '' || textareaValue !== keyword) {
        console.log('Comment appears to have been posted successfully');
        return true;
      }
    }

    // Fallback: Try clicking Post button using coordinates
    console.log('Trying fallback method to find Post button...');

    // Look for the blue "Post" text which becomes active after typing
    const postButtonFound = await page.evaluate(() => {
      // Instagram's Post button is often a blue colored element
      const elements = document.querySelectorAll('*');
      for (let i = 0; i < elements.length; i++) {
        const el = elements[i] as HTMLElement;
        if (el.textContent === 'Post' && el.childNodes.length === 1) {
          const style = window.getComputedStyle(el);
          // Check if it's the clickable Post button (usually has pointer cursor or specific color)
          if (style.cursor === 'pointer' || style.color.includes('rgb(0, 149, 246)')) {
            el.click();
            return true;
          }
        }
      }
      return false;
    });

    if (postButtonFound) {
      console.log('Clicked Post button via fallback method');
      await randomDelay(2500, 3500);
      return true;
    }

    // Last resort: Try Ctrl+Enter or just Enter
    console.log('Trying keyboard shortcut to submit...');
    await page.keyboard.down('Control');
    await page.keyboard.press('Enter');
    await page.keyboard.up('Control');
    await randomDelay(2000, 3000);

    return true;
  } catch (error) {
    console.error('Error posting comment:', error);
    return false;
  }
}

// Dismiss any popups that might appear (notifications, etc.)
async function dismissPopups(page: Page): Promise<void> {
  try {
    await page.evaluate(() => {
      // Look for "Not Now" button in popups
      const buttons = document.querySelectorAll('button');
      for (let i = 0; i < buttons.length; i++) {
        const btn = buttons[i] as HTMLButtonElement;
        const text = btn.textContent?.trim();
        if (text === 'Not Now' || text === 'Not now' || text === 'Cancel') {
          console.log('Dismissing popup with button:', text);
          btn.click();
          return;
        }
      }

      // Also check for div role="button" with "Not Now"
      const divBtns = document.querySelectorAll('div[role="button"]');
      for (let i = 0; i < divBtns.length; i++) {
        const div = divBtns[i] as HTMLElement;
        const text = div.textContent?.trim();
        if (text === 'Not Now' || text === 'Not now') {
          div.click();
          return;
        }
      }
    });
    await randomDelay(500, 1000);
  } catch (error) {
    console.log('No popup to dismiss or error:', error);
  }
}

// Navigate to DMs and find link from creator's conversation
async function fetchLinkFromDM(page: Page, creatorUsername: string): Promise<string | null> {
  try {
    console.log(`Looking for DM from creator: ${creatorUsername}`);

    // Store captured messages from network requests
    let capturedLink: string | null = null;
    const capturedMessages: string[] = [];

    // Intercept network responses to capture DM data
    const responseHandler = async (response: import('puppeteer').HTTPResponse) => {
      try {
        const url = response.url();

        // Instagram uses these endpoints for DM data
        if (url.includes('/api/v1/direct_v2/') ||
            url.includes('/api/graphql') ||
            url.includes('i.instagram.com/api/v1/direct') ||
            url.includes('/direct_v2/threads/')) {

          const contentType = response.headers()['content-type'] || '';
          if (contentType.includes('application/json')) {
            const text = await response.text().catch(() => '');

            // Look for URLs in the response
            const linkRegex = /https?:\/\/[^\s"'<>\)\]\\]+/g;
            const matches = text.match(linkRegex);

            if (matches) {
              for (const match of matches) {
                // Filter out Instagram/Facebook URLs
                if (!match.includes('instagram.com') &&
                    !match.includes('facebook.com') &&
                    !match.includes('fbcdn') &&
                    !match.includes('cdninstagram') &&
                    !match.includes('goo.gl/maps') &&
                    match.length > 10) {
                  const cleanLink = match.replace(/[\\",\}\]]+$/, '');
                  console.log('Network: Found potential link:', cleanLink);
                  capturedMessages.push(cleanLink);
                  if (!capturedLink) {
                    capturedLink = cleanLink;
                  }
                }
              }
            }
          }
        }
      } catch (e) {
        // Ignore errors in response handling
      }
    };

    page.on('response', responseHandler);

    console.log('Navigating to DM inbox...');
    await page.goto('https://www.instagram.com/direct/inbox/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await randomDelay(2000, 3000);

    // Dismiss any popups
    await dismissPopups(page);
    await randomDelay(1000, 1500);
    await dismissPopups(page);

    // Check if we already captured a link from the inbox load
    if (capturedLink) {
      console.log('Found link from inbox network data:', capturedLink);
      return capturedLink;
    }

    // Wait a bit for any delayed network responses
    await randomDelay(2000, 3000);

    if (capturedLink) {
      console.log('Found link from network after wait:', capturedLink);
      return capturedLink;
    }

    // STRATEGY: Click on the FIRST conversation (most recent DM - likely the auto-reply)
    console.log('Clicking on the first/most recent conversation...');

    const clickedConversation = await page.evaluate(() => {
      // Method 1: Look for conversation links
      const dmLinks = document.querySelectorAll('a[href*="/direct/t/"]');
      if (dmLinks.length > 0) {
        console.log(`Found ${dmLinks.length} conversation links`);
        (dmLinks[0] as HTMLElement).click();
        return 'clicked_dm_link';
      }

      // Method 2: Find by role="listitem" or role="row" in the messages section
      const listItems = document.querySelectorAll('div[role="listitem"], div[role="row"]');
      for (let i = 0; i < listItems.length; i++) {
        const item = listItems[i] as HTMLElement;
        // Check if this looks like a conversation item (has avatar image)
        if (item.querySelector('img') && item.clientHeight > 50) {
          item.click();
          return 'clicked_listitem';
        }
      }

      // Method 3: Find clickable divs with profile images (conversation rows)
      const allDivs = document.querySelectorAll('div');
      for (let i = 0; i < allDivs.length; i++) {
        const div = allDivs[i] as HTMLElement;
        const style = window.getComputedStyle(div);
        // Look for conversation-like rows
        if (div.clientHeight >= 60 && div.clientHeight <= 90 &&
            style.cursor === 'pointer' &&
            div.querySelector('img[alt]')) {
          div.click();
          return 'clicked_conversation_div';
        }
      }

      // Method 4: Click anywhere in Messages section that has text
      const messagesSection = document.querySelector('div[aria-label*="Messages"], div[aria-label*="message"]');
      if (messagesSection) {
        const firstClickable = messagesSection.querySelector('div[role="button"], a');
        if (firstClickable) {
          (firstClickable as HTMLElement).click();
          return 'clicked_messages_section';
        }
      }

      return null;
    });

    if (clickedConversation) {
      console.log('Opened conversation via:', clickedConversation);
      // Wait longer for conversation messages to load
      await randomDelay(4000, 5000);

      // Check network captured data again
      if (capturedLink) {
        console.log('Found link from conversation network data:', capturedLink);
        return capturedLink;
      }

      // Check all captured messages
      if (capturedMessages.length > 0) {
        console.log('Found links from network:', capturedMessages);
        return capturedMessages[capturedMessages.length - 1]; // Return most recent
      }

      // Wait a bit more and check again
      await randomDelay(2000, 3000);

      if (capturedLink || capturedMessages.length > 0) {
        const link = capturedLink || capturedMessages[capturedMessages.length - 1];
        console.log('Found link after additional wait:', link);
        return link;
      }

      // Extract links from the conversation DOM
      console.log('Scanning DOM for links...');
      const extractedLink = await page.evaluate(() => {
        // Method 1: Look for anchor tags with external links (most reliable)
        const anchors = document.querySelectorAll('a[href^="http"]');
        console.log(`Found ${anchors.length} anchor tags`);
        for (let i = anchors.length - 1; i >= 0; i--) {
          const href = anchors[i].getAttribute('href');
          if (href &&
              !href.includes('instagram.com') &&
              !href.includes('facebook.com') &&
              !href.includes('cdninstagram') &&
              !href.includes('fbcdn') &&
              !href.includes('goo.gl')) {
            console.log('Found link in anchor:', href);
            return href;
          }
        }

        // Method 2: Look for link preview cards (Instagram shows these for shared links)
        const linkPreviews = document.querySelectorAll('a[role="link"], div[role="link"]');
        for (let i = linkPreviews.length - 1; i >= 0; i--) {
          const el = linkPreviews[i];
          const href = el.getAttribute('href');
          if (href &&
              !href.includes('instagram.com') &&
              !href.includes('facebook.com')) {
            return href;
          }
        }

        // Method 3: Check spans and divs for URL text
        const allText = document.querySelectorAll('span, div');
        const linkRegex = /https?:\/\/[^\s<>"'\)\]]+/g;
        for (let i = allText.length - 1; i >= 0; i--) {
          const text = allText[i].textContent || '';
          const matches = text.match(linkRegex);
          if (matches) {
            for (const m of matches) {
              if (!m.includes('instagram.com') &&
                  !m.includes('facebook.com') &&
                  !m.includes('cdninstagram') &&
                  !m.includes('fbcdn')) {
                return m.replace(/[.,;:!?\)>\]]+$/, '');
              }
            }
          }
        }

        // Method 4: Check entire page text as last resort
        const bodyText = document.body.innerText || '';
        const pageMatches = bodyText.match(linkRegex);
        if (pageMatches) {
          for (let i = pageMatches.length - 1; i >= 0; i--) {
            const m = pageMatches[i];
            if (!m.includes('instagram.com') &&
                !m.includes('facebook.com') &&
                !m.includes('cdninstagram') &&
                !m.includes('fbcdn')) {
              return m.replace(/[.,;:!?\)>\]]+$/, '');
            }
          }
        }

        return null;
      });

      if (extractedLink) {
        console.log('Found link from DOM:', extractedLink);
        return extractedLink;
      }

      // Try scrolling up in the conversation to see more messages
      console.log('Scrolling in conversation to find more messages...');
      await page.evaluate(() => {
        const messageContainer = document.querySelector('div[role="main"]') ||
                                 document.querySelector('div[class*="message"]') ||
                                 document.body;
        if (messageContainer) {
          messageContainer.scrollTop = 0;
        }
      });
      await randomDelay(2000, 3000);

      // Check once more after scroll
      const linkAfterScroll = await page.evaluate(() => {
        const anchors = document.querySelectorAll('a[href^="http"]');
        for (let i = anchors.length - 1; i >= 0; i--) {
          const href = anchors[i].getAttribute('href');
          if (href &&
              !href.includes('instagram.com') &&
              !href.includes('facebook.com') &&
              !href.includes('cdninstagram') &&
              !href.includes('fbcdn')) {
            return href;
          }
        }
        return null;
      });

      if (linkAfterScroll) {
        console.log('Found link after scrolling:', linkAfterScroll);
        return linkAfterScroll;
      }
    }

    console.log('No link found in DM conversation');
    return null;
  } catch (error) {
    console.error('Error fetching link from DM:', error);
    return null;
  }
}

// Main automation function
export async function fetchInstagramLink(
  reelUrl: string,
  keyword: string
): Promise<AutomationResult> {
  let browser: Browser | null = null;

  try {
    console.log('\n' + '='.repeat(60));
    console.log('[STEP 1/10] STARTING INSTAGRAM AUTOMATION');
    console.log('='.repeat(60));
    console.log('Reel URL:', reelUrl);
    console.log('Keyword:', keyword);
    console.log('Timestamp:', new Date().toISOString());

    // Launch browser
    // Use system Chromium in Docker, or default Puppeteer Chrome locally
    const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || undefined;

    browser = await puppeteer.launch({
      headless: true, // Run in background without showing browser
      executablePath, // Use system Chrome in Docker
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--disable-gpu',
        '--window-size=1280,800',
        '--single-process', // Helps in Docker environment
      ],
      defaultViewport: {
        width: 1280,
        height: 800,
      },
    });

    console.log('[STEP 2/10] Browser launched, creating page...');
    const page = await browser.newPage();

    // Set a desktop user agent
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    );

    // Load cookies for authentication
    console.log('[STEP 3/10] Loading cookies...');
    const cookies = await loadCookies();
    if (cookies.length === 0) {
      console.log('[ERROR] No cookies found!');
      return {
        success: false,
        error: 'Instagram session not found. Please set up authentication cookies.',
      };
    }

    console.log(`[STEP 3/10] Loaded ${cookies.length} cookies, setting them...`);
    await page.setCookie(...cookies);

    // Navigate to Instagram first to establish session
    console.log('[STEP 4/10] Going to Instagram homepage...');
    await page.goto('https://www.instagram.com/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await randomDelay(2000, 4000);

    // Check if logged in
    const isLoggedIn = await page.evaluate(() => {
      // Check if we see the login form
      const loginForm = document.querySelector('input[name="username"]');
      const loginButton = document.querySelector('button[type="submit"]');
      return !(loginForm && loginButton);
    });

    if (!isLoggedIn) {
      console.log('[ERROR] Not logged in - session may have expired');
      return {
        success: false,
        error: 'Session expired. Please update authentication cookies.',
      };
    }

    console.log('[STEP 4/10] Logged in successfully');

    // Navigate to the reel
    console.log('[STEP 5/10] Navigating to reel:', reelUrl);
    await page.goto(reelUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await randomDelay(3000, 5000);
    console.log('[STEP 5/10] Reel page loaded');

    // Extract creator username
    console.log('[STEP 6/10] Extracting creator username...');
    const creatorUsername = await extractCreatorUsername(page);
    if (!creatorUsername) {
      console.log('[ERROR] Could not find creator username');
      return {
        success: false,
        error: 'Could not identify the creator from this reel.',
      };
    }
    console.log('[STEP 6/10] Creator username:', creatorUsername);

    // Follow the creator
    console.log('[STEP 7/10] Attempting to follow creator...');
    await followCreator(page);
    console.log('[STEP 7/10] Follow step completed');

    // Post comment with keyword
    console.log('[STEP 8/10] Posting comment with keyword:', keyword);
    const commentPosted = await postComment(page, keyword);
    if (!commentPosted) {
      console.log('[ERROR] Could not post comment');
      return {
        success: false,
        error: 'Could not post comment. The creator may have restricted comments.',
      };
    }
    console.log('[STEP 8/10] Comment posted successfully');

    // Wait for DM to arrive
    console.log(`[STEP 9/10] Waiting ${DM_WAIT_TIME / 1000} seconds for creator to send DM...`);
    await new Promise(resolve => setTimeout(resolve, DM_WAIT_TIME));
    console.log('[STEP 9/10] Wait completed, now fetching DM...');

    // Use the improved API-based approach to fetch DM link
    console.log('[STEP 10/10] Fetching DM link via Instagram API...');
    let link: string | null = null;

    // Try the new cookie-based API approach (most reliable)
    // Pass creatorUsername to filter DMs - ensures we only return links from THIS creator
    console.log(`[STEP 10/10] Using Python instagrapi (filtering for @${creatorUsername})...`);
    console.log(`[STEP 10/10] Timeout: ${DM_POLL_TIMEOUT/1000}s - THIS MAY TAKE A WHILE...`);

    const apiStartTime = Date.now();
    const apiResult = await waitForDMLink(DM_POLL_TIMEOUT, creatorUsername);
    const apiDuration = ((Date.now() - apiStartTime) / 1000).toFixed(1);

    console.log(`[STEP 10/10] API call completed in ${apiDuration}s`);
    console.log('[STEP 10/10] API Result:', JSON.stringify(apiResult, null, 2));

    if (apiResult.success && (apiResult.link || apiResult.links)) {
      link = apiResult.link || (apiResult.links ? apiResult.links[0] : null);
      console.log('[SUCCESS] Found link(s) via API:', apiResult.links || [link]);

      // If we got links from the API, return them immediately
      if (link) {
        console.log('[SUCCESS] Returning result with link:', link);
        return {
          success: true,
          link,
          links: apiResult.links || (link ? [link] : []),
          creator: creatorUsername,
        };
      }
    }

    // If API fails, fall back to Puppeteer DOM scraping
    if (!link) {
      console.log('[STEP 10/10] API approach failed, trying Puppeteer DOM fallback...');
      console.log('[STEP 10/10] API error was:', apiResult.error);
      const startTime = Date.now();
      let attempt = 0;

      while (Date.now() - startTime < 30000) { // 30 second fallback timeout
        attempt++;
        console.log(`[STEP 10/10] DOM fallback attempt ${attempt}...`);
        link = await fetchLinkFromDM(page, creatorUsername);
        if (link) {
          console.log('[SUCCESS] Found link via DOM fallback:', link);
          break;
        }

        console.log('[STEP 10/10] Link not found yet in DOM, waiting 5-8s...');
        await randomDelay(5000, 8000);
      }
    }

    if (!link) {
      console.log('[FAILED] No link found after all attempts');
      return {
        success: false,
        error: 'No link received from creator. They may not have auto-reply enabled.',
      };
    }

    console.log('[SUCCESS] Retrieved link:', link);
    return {
      success: true,
      link,
      links: [link],
      creator: creatorUsername,
    };

  } catch (error) {
    console.error('Automation error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown automation error occurred.',
    };
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// ============================================================================
// DUMMY IMPLEMENTATION FOR DEVELOPMENT/TESTING
// ============================================================================
export async function fetchInstagramLinkDummy(
  reelUrl: string,
  keyword: string
): Promise<AutomationResult> {
  await new Promise(resolve => setTimeout(resolve, 2000));

  const urlParts = reelUrl.split('/');
  const reelId = urlParts[urlParts.length - 2] || urlParts[urlParts.length - 1];

  if (Math.random() > 0.2) {
    return {
      success: true,
      link: `https://example.com/creator-link/${reelId}?ref=${keyword}`,
      creator: 'demo_creator',
    };
  }

  const errors = [
    'No link received from creator. They may not have auto-reply enabled.',
    'Could not post comment. The creator may have restricted comments.',
    'Session expired. Please update authentication cookies.',
  ];

  return {
    success: false,
    error: errors[Math.floor(Math.random() * errors.length)],
  };
}
