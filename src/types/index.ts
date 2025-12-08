// API Request/Response Types
export interface FetchLinkRequest {
  reelUrl: string;
  keyword: string;
}

export interface FetchLinkResponse {
  success: boolean;
  link?: string;
  creator?: string;
  cached?: boolean;
  error?: string;
  message?: string;
}

// Firestore Document Types
export interface ReelDocument {
  reelUrl: string;
  creator: string;
  fetchedLink: string;
  keyword: string;
  fetchedAt: Date;
  fetchedBy: string;
}

// UI State Types
export type FetchStatus = 'idle' | 'loading' | 'success' | 'error';

export interface FetchState {
  status: FetchStatus;
  link?: string;
  cached?: boolean;
  error?: string;
}

// Instagram Cookie Types
export interface InstagramCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite?: 'Strict' | 'Lax' | 'None';
}
