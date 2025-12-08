import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { fetchInstagramLink, fetchInstagramLinkDummy } from '@/lib/instagram-automation';
import { FetchLinkRequest, FetchLinkResponse, ReelDocument } from '@/types';
import { Timestamp } from 'firebase-admin/firestore';

// Set to true to use real Instagram automation (Puppeteer), false for testing
const USE_REAL_AUTOMATION = true;

// Helper to generate a consistent document ID from reel URL
function generateReelId(reelUrl: string): string {
  // Extract the reel/post ID from the URL
  const match = reelUrl.match(/\/(reel|p)\/([^/?]+)/);
  if (match) {
    return match[2];
  }
  // Fallback: hash the URL
  return Buffer.from(reelUrl).toString('base64').replace(/[/+=]/g, '_').slice(0, 20);
}

// Validate Instagram reel URL
function isValidReelUrl(url: string): boolean {
  const pattern = /^https?:\/\/(www\.)?instagram\.com\/(reel|p)\/[\w-]+\/?/i;
  return pattern.test(url);
}

export async function POST(request: NextRequest): Promise<NextResponse<FetchLinkResponse>> {
  try {
    // Parse request body
    const body: FetchLinkRequest = await request.json();
    const { reelUrl, keyword } = body;

    // Validate inputs
    if (!reelUrl || typeof reelUrl !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Reel URL is required' },
        { status: 400 }
      );
    }

    if (!keyword || typeof keyword !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Keyword is required' },
        { status: 400 }
      );
    }

    if (!isValidReelUrl(reelUrl)) {
      return NextResponse.json(
        { success: false, error: 'Invalid Instagram Reel URL' },
        { status: 400 }
      );
    }

    // Sanitize keyword
    const sanitizedKeyword = keyword.trim().slice(0, 50);
    if (sanitizedKeyword.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Keyword cannot be empty' },
        { status: 400 }
      );
    }

    // Generate document ID
    const reelId = generateReelId(reelUrl);

    // Check Firestore cache
    try {
      const db = getAdminFirestore();
      const docRef = db.collection('reels').doc(reelId);
      const docSnap = await docRef.get();

      if (docSnap.exists) {
        const data = docSnap.data() as ReelDocument;
        // Return cached result
        return NextResponse.json({
          success: true,
          link: data.fetchedLink,
          creator: data.creator,
          cached: true,
          message: 'Fetched from cache',
        });
      }
    } catch (dbError) {
      // If Firestore is not configured, continue without caching
      console.warn('Firestore not available, proceeding without cache:', dbError);
    }

    // =========================================================================
    // AUTOMATION LOGIC
    // =========================================================================
    //
    // For production, replace fetchInstagramLinkDummy with fetchInstagramLink:
    //
    // import { fetchInstagramLink } from '@/lib/instagram-automation';
    // const result = await fetchInstagramLink(reelUrl, sanitizedKeyword);
    //
    // The dummy function simulates the automation for development/testing.
    // =========================================================================

    const result = USE_REAL_AUTOMATION
      ? await fetchInstagramLink(reelUrl, sanitizedKeyword)
      : await fetchInstagramLinkDummy(reelUrl, sanitizedKeyword);

    if (!result.success) {
      return NextResponse.json({
        success: false,
        error: result.error || 'Failed to fetch link',
      });
    }

    // Save to Firestore cache
    try {
      const db = getAdminFirestore();
      const docRef = db.collection('reels').doc(reelId);

      const reelData: ReelDocument = {
        reelUrl,
        creator: result.creator || 'unknown',
        fetchedLink: result.link!,
        keyword: sanitizedKeyword,
        fetchedAt: Timestamp.now() as unknown as Date,
        fetchedBy: 'api', // In production, use authenticated user ID
      };

      await docRef.set(reelData);
    } catch (dbError) {
      // Log but don't fail the request if caching fails
      console.warn('Failed to cache result in Firestore:', dbError);
    }

    return NextResponse.json({
      success: true,
      link: result.link,
      links: result.links || (result.link ? [result.link] : []),  // Return all links
      creator: result.creator,
      cached: false,
      message: 'Fetched successfully',
    });

  } catch (error) {
    console.error('API error:', error);

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON in request body' },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Health check endpoint
export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    status: 'ok',
    service: 'FetchLink API',
    timestamp: new Date().toISOString(),
  });
}
