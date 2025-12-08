'use client';

import { useState, FormEvent } from 'react';
import LoadingSpinner from '@/components/LoadingSpinner';
import SuccessResult from '@/components/SuccessResult';
import ErrorMessage from '@/components/ErrorMessage';
import { FetchState, FetchLinkResponse } from '@/types';

export default function Home() {
  const [reelUrl, setReelUrl] = useState('');
  const [keyword, setKeyword] = useState('');
  const [fetchState, setFetchState] = useState<FetchState>({ status: 'idle' });

  const validateReelUrl = (url: string): boolean => {
    const instagramReelRegex = /^https?:\/\/(www\.)?instagram\.com\/(reel|p)\/[\w-]+\/?/i;
    return instagramReelRegex.test(url);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    // Validate inputs
    if (!reelUrl.trim()) {
      setFetchState({ status: 'error', error: 'Please enter an Instagram Reel URL.' });
      return;
    }

    if (!validateReelUrl(reelUrl)) {
      setFetchState({ status: 'error', error: 'Please enter a valid Instagram Reel URL.' });
      return;
    }

    if (!keyword.trim()) {
      setFetchState({ status: 'error', error: 'Please enter a keyword to look for in DMs.' });
      return;
    }

    // Start loading
    setFetchState({ status: 'loading' });

    try {
      const response = await fetch('/api/fetchLink', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reelUrl: reelUrl.trim(),
          keyword: keyword.trim(),
        }),
      });

      const data: FetchLinkResponse = await response.json();

      if (data.success && data.link) {
        setFetchState({
          status: 'success',
          link: data.link,
          cached: data.cached,
        });
      } else {
        setFetchState({
          status: 'error',
          error: data.error || data.message || 'Could not fetch link. Try again later.',
        });
      }
    } catch (error) {
      console.error('Fetch error:', error);
      setFetchState({
        status: 'error',
        error: 'Network error. Please check your connection and try again.',
      });
    }
  };

  const handleReset = () => {
    setFetchState({ status: 'idle' });
    setReelUrl('');
    setKeyword('');
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-md">
        {/* Logo / Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl sm:text-5xl font-bold gradient-text mb-3">
            FetchLink
          </h1>
          <p className="text-gray-600 text-sm sm:text-base">
            Get Instagram creator links instantly from their DMs
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8 card-hover">
          {fetchState.status === 'idle' || fetchState.status === 'error' ? (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Reel URL Input */}
              <div>
                <label htmlFor="reelUrl" className="block text-sm font-medium text-gray-700 mb-2">
                  Reel URL
                </label>
                <input
                  type="url"
                  id="reelUrl"
                  value={reelUrl}
                  onChange={(e) => setReelUrl(e.target.value)}
                  placeholder="Paste Instagram Reel link"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all text-gray-800 placeholder:text-gray-400"
                />
              </div>

              {/* Keyword Input */}
              <div>
                <label htmlFor="keyword" className="block text-sm font-medium text-gray-700 mb-2">
                  Comment Keyword
                </label>
                <input
                  type="text"
                  id="keyword"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="e.g., link, fit, combo"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all text-gray-800 placeholder:text-gray-400"
                />
              </div>

              {/* Error Display */}
              {fetchState.status === 'error' && (
                <ErrorMessage message={fetchState.error} />
              )}

              {/* Submit Button */}
              <button
                type="submit"
                className="w-full bg-primary hover:bg-primary-dark text-white font-semibold py-4 px-6 rounded-xl transition-all duration-200 btn-press shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30"
              >
                <span className="flex items-center justify-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                  </svg>
                  Fetch Link
                </span>
              </button>
            </form>
          ) : fetchState.status === 'loading' ? (
            <div className="py-8">
              <LoadingSpinner />
            </div>
          ) : fetchState.status === 'success' && fetchState.link ? (
            <div className="space-y-6">
              <SuccessResult link={fetchState.link} cached={fetchState.cached} />

              <button
                onClick={handleReset}
                className="w-full text-gray-500 hover:text-gray-700 text-sm font-medium transition-colors"
              >
                Fetch another link
              </button>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="text-center mt-6 text-gray-400 text-xs">
          <p>Tip: The keyword should match what the creator asks you to comment</p>
        </div>
      </div>
    </main>
  );
}
