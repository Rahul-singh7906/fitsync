# FetchLink

A minimal app that lets users paste an Instagram Reel link and automatically retrieves the creator's shared link from their DM.

## Tech Stack

- **Frontend**: Next.js 14, TailwindCSS
- **Backend**: Node.js with Puppeteer automation
- **Database**: Firebase Firestore
- **Hosting**: Vercel (Frontend), Firebase Functions or VPS (Backend)

## Project Structure

```
fetchlink/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── fetchLink/
│   │   │       └── route.ts      # Backend API endpoint
│   │   ├── globals.css           # Global styles
│   │   ├── layout.tsx            # Root layout
│   │   └── page.tsx              # Home page
│   ├── components/
│   │   ├── LoadingSpinner.tsx    # Loading state component
│   │   ├── SuccessResult.tsx     # Success state component
│   │   └── ErrorMessage.tsx      # Error state component
│   ├── lib/
│   │   ├── firebase.ts           # Firebase client SDK
│   │   ├── firebase-admin.ts     # Firebase Admin SDK
│   │   └── instagram-automation.ts # Puppeteer automation
│   └── types/
│       └── index.ts              # TypeScript types
├── cookies/
│   └── ig_session.example.json   # Example cookies file
├── public/                       # Static assets
└── ...config files
```

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy the example environment file:

```bash
cp .env.local.example .env.local
```

Update `.env.local` with your Firebase credentials:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
FIREBASE_SERVICE_ACCOUNT_KEY={"type":"service_account",...}
```

### 3. Set Up Instagram Cookies

1. Log in to Instagram in your browser
2. Open DevTools → Application → Cookies → instagram.com
3. Export cookies and save to `cookies/ig_session.json`

Required cookies:
- `sessionid`
- `csrftoken`
- `ds_user_id`

### 4. Set Up Firebase Firestore

Create a Firestore database with the following structure:

```
reels/
  └── {reel_id}/
      ├── reelUrl: string
      ├── creator: string
      ├── fetchedLink: string
      ├── keyword: string
      ├── fetchedAt: timestamp
      └── fetchedBy: string
```

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## API Endpoints

### POST /api/fetchLink

Fetches the creator's link from a reel.

**Request:**
```json
{
  "reelUrl": "https://www.instagram.com/reel/xxxx/",
  "keyword": "link"
}
```

**Response (Success):**
```json
{
  "success": true,
  "link": "https://example.com/creator-link",
  "creator": "creator_username",
  "cached": false
}
```

**Response (Cached):**
```json
{
  "success": true,
  "link": "https://example.com/creator-link",
  "creator": "creator_username",
  "cached": true
}
```

**Response (Error):**
```json
{
  "success": false,
  "error": "Error message here"
}
```

## Switching to Real Automation

The project includes a dummy automation function for development. To enable real Instagram automation:

1. Open `src/app/api/fetchLink/route.ts`
2. Change the import from `fetchInstagramLinkDummy` to `fetchInstagramLink`
3. Ensure cookies are properly configured

```typescript
// Change this:
import { fetchInstagramLinkDummy } from '@/lib/instagram-automation';
const result = await fetchInstagramLinkDummy(reelUrl, sanitizedKeyword);

// To this:
import { fetchInstagramLink } from '@/lib/instagram-automation';
const result = await fetchInstagramLink(reelUrl, sanitizedKeyword);
```

## Deployment

### Vercel (Frontend)

1. Push to GitHub
2. Import project in Vercel
3. Add environment variables
4. Deploy

### Backend (Puppeteer)

For Puppeteer automation, you'll need a server environment:

**Option 1: Firebase Cloud Functions**
- Use `puppeteer-core` with `chrome-aws-lambda`
- Deploy as a Cloud Function

**Option 2: VPS**
- Deploy to a VPS (DigitalOcean, AWS EC2, etc.)
- Install Chrome/Chromium
- Run as a Node.js service

## Security Considerations

- Never commit cookies or service account keys
- Use rotating proxies for production
- Implement rate limiting
- Use multiple Instagram service accounts
- Add random delays to mimic human behavior

## License

MIT
