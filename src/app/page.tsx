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
    <main className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-8 noise-overlay">
      {/* Decorative elements */}
      <div className="fixed top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl"></div>
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Logo / Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 mb-5 float-animation shadow-lg shadow-indigo-500/30">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold gradient-text mb-3 tracking-tight">
            FetchLink
          </h1>
          <p className="text-gray-400 text-sm sm:text-base">
            Get creator links instantly from Instagram DMs
          </p>
        </div>

        {/* Main Card */}
        <div className="glass-card rounded-3xl p-6 sm:p-8">
          {fetchState.status === 'idle' || fetchState.status === 'error' ? (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Reel URL Input */}
              <div>
                <label htmlFor="reelUrl" className="block text-sm font-medium text-gray-300 mb-2">
                  Reel URL
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <input
                    type="url"
                    id="reelUrl"
                    value={reelUrl}
                    onChange={(e) => setReelUrl(e.target.value)}
                    placeholder="Paste Instagram Reel link"
                    className="w-full pl-12 pr-4 py-4 rounded-xl bg-white/5 border border-white/10 focus:border-indigo-500/50 input-glow outline-none text-white placeholder:text-gray-500"
                  />
                </div>
              </div>

              {/* Keyword Input */}
              <div>
                <label htmlFor="keyword" className="block text-sm font-medium text-gray-300 mb-2">
                  Comment Keyword
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
                    </svg>
                  </div>
                  <input
                    type="text"
                    id="keyword"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="e.g., link, fit, combo"
                    className="w-full pl-12 pr-4 py-4 rounded-xl bg-white/5 border border-white/10 focus:border-indigo-500/50 input-glow outline-none text-white placeholder:text-gray-500"
                  />
                </div>
              </div>

              {/* Error Display */}
              {fetchState.status === 'error' && (
                <ErrorMessage message={fetchState.error} />
              )}

              {/* Submit Button */}
              <button
                type="submit"
                className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-semibold py-4 px-6 rounded-xl btn-glow shadow-lg shadow-indigo-500/25"
              >
                <span className="flex items-center justify-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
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
                className="w-full text-gray-400 hover:text-white text-sm font-medium transition-colors py-2"
              >
                Fetch another link
              </button>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="text-center mt-8 text-gray-500 text-xs">
          <p>Tip: Use the keyword the creator asks you to comment</p>
        </div>
      </div>
    </main>
  );
}
