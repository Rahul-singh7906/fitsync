# FetchLink

> Automatically fetch product links from Instagram creator DMs after commenting on their reels.

---

## Overview

FetchLink automates the process of getting product links that creators share via auto-DM when you comment a keyword on their reel.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              USER JOURNEY                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   User sees reel      User enters URL        FetchLink does magic           │
│   with "DM LINK"  →   + keyword on our   →   (follow, comment, fetch DM) →  │
│   in comments         website                                               │
│                                                                             │
│                                              User gets product              │
│                                          ←   links instantly!               │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Tech Stack

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           TECHNOLOGY STACK                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                         FRONTEND                                     │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                  │   │
│  │  │  Next.js 14 │  │ TailwindCSS │  │ TypeScript  │                  │   │
│  │  │   (React)   │  │   (Styling) │  │   (Types)   │                  │   │
│  │  └─────────────┘  └─────────────┘  └─────────────┘                  │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                   │                                         │
│                                   ▼                                         │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                         BACKEND                                      │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                  │   │
│  │  │  Next.js    │  │  Puppeteer  │  │  Python     │                  │   │
│  │  │  API Routes │  │  (Browser)  │  │ (instagrapi)│                  │   │
│  │  └─────────────┘  └─────────────┘  └─────────────┘                  │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                   │                                         │
│                                   ▼                                         │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                         STORAGE                                      │   │
│  │  ┌─────────────┐  ┌─────────────┐                                   │   │
│  │  │  Firebase   │  │   Session   │                                   │   │
│  │  │  Firestore  │  │   Cookies   │                                   │   │
│  │  └─────────────┘  └─────────────┘                                   │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Stack Details

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Frontend** | Next.js 14 | React framework with App Router |
| **Styling** | TailwindCSS | Utility-first CSS framework |
| **Language** | TypeScript | Type-safe JavaScript |
| **Browser Automation** | Puppeteer | Headless Chrome for Instagram interaction |
| **DM Fetching** | Python + instagrapi | Instagram mobile API for DM access |
| **Database** | Firebase Firestore | Cache fetched links |
| **Session** | JSON cookies | Persistent Instagram login |

---

## Architecture Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        REQUEST FLOW ARCHITECTURE                             │
└─────────────────────────────────────────────────────────────────────────────┘

    ┌──────────┐         ┌──────────────┐         ┌──────────────┐
    │  User    │ ──1──▶  │   Next.js    │ ──2──▶  │   Firebase   │
    │ Browser  │         │   Frontend   │         │   (Cache)    │
    └──────────┘         └──────────────┘         └──────────────┘
                                │                        │
                                │ 3 (if not cached)      │
                                ▼                        │
                         ┌──────────────┐                │
                         │   API Route  │                │
                         │ /api/fetchLink│               │
                         └──────────────┘                │
                                │                        │
                    ┌───────────┴───────────┐            │
                    ▼                       ▼            │
             ┌──────────────┐        ┌──────────────┐    │
             │  Puppeteer   │        │   Python     │    │
             │  (Browser)   │        │ (instagrapi) │    │
             └──────────────┘        └──────────────┘    │
                    │                       │            │
                    │ 4. Follow + Comment   │            │
                    ▼                       │            │
             ┌──────────────┐               │            │
             │  Instagram   │◀──────────────┘            │
             │    Reel      │  5. Fetch DM               │
             └──────────────┘                            │
                    │                                    │
                    │ 6. Auto-DM with links              │
                    ▼                                    │
             ┌──────────────┐                            │
             │  Creator's   │ ──7──▶ Save to cache ──────┘
             │     DM       │
             └──────────────┘
                    │
                    │ 8. Return links to user
                    ▼
             ┌──────────────┐
             │   SUCCESS!   │
             │  Links shown │
             └──────────────┘
```

---

## DM Fetch Process

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         DM FETCHING MECHANISM                                │
└─────────────────────────────────────────────────────────────────────────────┘

Step 1: Puppeteer Browser Automation
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│   Load Cookies  ──▶  Navigate to Reel  ──▶  Extract Creator Username       │
│        │                    │                        │                      │
│        ▼                    ▼                        ▼                      │
│   Login Session       Open Reel Page         Find @username                 │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│   Follow Creator  ──▶  Post Comment (keyword)  ──▶  Wait for Auto-DM       │
│        │                       │                          │                 │
│        ▼                       ▼                          ▼                 │
│   Click Follow          Type keyword              15 second delay           │
│   Button               Click "Post"                                         │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
Step 2: Python instagrapi (DM Fetch)
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│   Load Session  ──▶  Fetch Inbox  ──▶  Filter by Creator  ──▶  Extract     │
│        │                  │                   │                  Links      │
│        ▼                  ▼                   ▼                    │        │
│   Persistent         Get recent         Match @creator            ▼        │
│   Login (2-3 mo)     DM threads         username            Return ALL     │
│                                                              product links │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Multi-User Safety

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    CONCURRENT USER HANDLING                                  │
└─────────────────────────────────────────────────────────────────────────────┘

Problem: Multiple users accessing simultaneously could get wrong DMs

     User A                         User B
        │                              │
        ▼                              ▼
   @creator_x reel               @creator_y reel
        │                              │
        └──────────┬───────────────────┘
                   │
                   ▼
            ┌─────────────┐
            │   Shared    │  ◀── Both DMs arrive in same inbox!
            │   Inbox     │
            └─────────────┘

Solution: Filter DMs by Creator Username

     User A                         User B
        │                              │
        ▼                              ▼
   @creator_x reel               @creator_y reel
        │                              │
        ▼                              ▼
   Filter: @creator_x            Filter: @creator_y
        │                              │
        ▼                              ▼
   ┌─────────────┐              ┌─────────────┐
   │ Only DMs    │              │ Only DMs    │
   │ from        │              │ from        │
   │ @creator_x  │              │ @creator_y  │
   └─────────────┘              └─────────────┘
        │                              │
        ▼                              ▼
   Correct links!               Correct links!
```

---

## Session Management

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                     PERSISTENT SESSION STRATEGY                              │
└─────────────────────────────────────────────────────────────────────────────┘

                    ┌─────────────────────┐
                    │   First Time Setup  │
                    └─────────────────────┘
                              │
                              ▼
                    ┌─────────────────────┐
                    │  Browser Cookies    │
                    │  (ig_session.json)  │
                    └─────────────────────┘
                              │
                              ▼
                    ┌─────────────────────┐
                    │ setup_persistent_   │
                    │ session.py          │
                    └─────────────────────┘
                              │
                              ▼
                    ┌─────────────────────┐
                    │  instagrapi Session │
                    │  (ig_instagrapi_    │
                    │   session.json)     │
                    └─────────────────────┘
                              │
                              ▼
              ┌───────────────────────────────┐
              │    VALID FOR 2-3 MONTHS!      │
              │                               │
              │  • Auto-refreshes on each use │
              │  • No password needed         │
              │  • Survives IP changes        │
              └───────────────────────────────┘
```

---

## Project Structure

```
fetchlink/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── fetchLink/
│   │   │       └── route.ts          # API endpoint
│   │   ├── globals.css               # Global styles + animations
│   │   ├── layout.tsx                # Root layout
│   │   └── page.tsx                  # Home page
│   │
│   ├── components/
│   │   ├── LoadingSpinner.tsx        # Animated progress UI
│   │   ├── SuccessResult.tsx         # Success state
│   │   └── ErrorMessage.tsx          # Error state
│   │
│   ├── lib/
│   │   ├── firebase.ts               # Firebase client
│   │   ├── firebase-admin.ts         # Firebase admin
│   │   ├── instagram-automation.ts   # Puppeteer automation
│   │   ├── instagram-api.ts          # DM API + Python bridge
│   │   └── instagram-python.ts       # Python script runner
│   │
│   └── types/
│       └── index.ts                  # TypeScript types
│
├── scripts/
│   ├── fetch_dm_link_v3.py           # Main DM fetcher (with creator filter)
│   ├── fetch_dm_link_production.py   # Multi-account version
│   └── setup_persistent_session.py   # One-time session setup
│
├── cookies/
│   ├── ig_session.json               # Browser cookies (gitignored)
│   ├── ig_instagrapi_session.json    # Persistent session (gitignored)
│   └── ig_session.example.json       # Example template
│
└── config files...
```

---

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
pip install instagrapi
```

### 2. Configure Instagram Session

```bash
# Step 1: Create cookies/ig_session.json with your browser cookies
{
  "sessionid": "your_session_id",
  "csrftoken": "your_csrf_token",
  "ds_user_id": "your_user_id",
  "mid": "your_mid",
  "ig_did": "your_ig_did"
}

# Step 2: Create persistent session (one-time)
python scripts/setup_persistent_session.py
```

### 3. Run Development Server

```bash
npm run dev
```

---

## API Reference

### POST /api/fetchLink

```
Request:
┌─────────────────────────────────────┐
│ {                                   │
│   "reelUrl": "https://instagram..." │
│   "keyword": "link"                 │
│ }                                   │
└─────────────────────────────────────┘
                    │
                    ▼
Response (Success):
┌─────────────────────────────────────┐
│ {                                   │
│   "success": true,                  │
│   "link": "https://product.com/...",│
│   "links": ["url1", "url2", ...],   │
│   "creator": "creator_username",    │
│   "cached": false                   │
│ }                                   │
└─────────────────────────────────────┘
```

---

## Key Features

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              FEATURES                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ✓ Persistent Sessions      Sessions last 2-3 months, auto-refresh         │
│                                                                             │
│  ✓ Multi-Link Support       Returns ALL links from creator's DM            │
│                                                                             │
│  ✓ Creator Verification     Filters DMs by creator username                │
│                                                                             │
│  ✓ Headless Browser         Runs invisibly in background                   │
│                                                                             │
│  ✓ Engaging Loading UI      Animated progress with fun messages            │
│                                                                             │
│  ✓ Caching                  Firebase stores fetched links                  │
│                                                                             │
│  ✓ Rate Limit Handling      Automatic retry with backoff                   │
│                                                                             │
│  ✓ Multi-Account Ready      Production scaling with account pool           │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Security Notes

- Never commit cookies or session files
- Use `.gitignore` for sensitive data
- Rotate sessions periodically
- Implement rate limiting for production
- Use multiple bot accounts for scale

---

## License

MIT
