'use client';

import { useState, useEffect } from 'react';

const steps = [
  { id: 1, text: "Initializing", subtext: "Preparing your request...", duration: 5000 },
  { id: 2, text: "Connecting", subtext: "Establishing secure connection...", duration: 4000 },
  { id: 3, text: "Processing", subtext: "Working some magic...", duration: 3000 },
  { id: 4, text: "Almost there", subtext: "Just a few more seconds...", duration: 4000 },
  { id: 5, text: "Fetching data", subtext: "Retrieving your links...", duration: 20000 },
  { id: 6, text: "Nearly done", subtext: "Finalizing everything...", duration: 10000 },
  { id: 7, text: "Final touches", subtext: "Polishing up...", duration: 8000 },
  { id: 8, text: "Wrapping up", subtext: "Here it comes...", duration: 6000 },
];

const funFacts = [
  "Good things come to those who wait",
  "Grab a coffee, we've got this handled",
  "Quality takes time, and we're all about quality",
  "Almost there... patience is a virtue",
  "Great things are brewing just for you",
];

export default function LoadingSpinner() {
  const [currentStep, setCurrentStep] = useState(0);
  const [progress, setProgress] = useState(0);
  const [funFactIndex, setFunFactIndex] = useState(0);
  const [elapsedTime, setElapsedTime] = useState(0);

  useEffect(() => {
    const totalDuration = steps.reduce((acc, step) => acc + step.duration, 0);
    let elapsed = 0;

    const interval = setInterval(() => {
      elapsed += 100;
      setElapsedTime(Math.floor(elapsed / 1000));

      const overallProgress = Math.min((elapsed / totalDuration) * 100, 95);
      setProgress(overallProgress);

      let accumulatedTime = 0;
      for (let i = 0; i < steps.length; i++) {
        accumulatedTime += steps[i].duration;
        if (elapsed < accumulatedTime) {
          setCurrentStep(i);
          break;
        }
      }
    }, 100);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setFunFactIndex((prev) => (prev + 1) % funFacts.length);
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  const currentStepData = steps[currentStep];

  return (
    <div className="w-full max-w-md mx-auto p-6">
      {/* Main progress circle */}
      <div className="flex justify-center mb-8">
        <div className="relative w-36 h-36">
          {/* Outer glow */}
          <div className="absolute inset-0 rounded-full bg-indigo-500/20 blur-xl animate-pulse"></div>

          {/* Background circle */}
          <svg className="w-full h-full transform -rotate-90 relative z-10">
            <circle
              cx="72"
              cy="72"
              r="64"
              stroke="currentColor"
              strokeWidth="6"
              fill="none"
              className="text-white/5"
            />
            <circle
              cx="72"
              cy="72"
              r="64"
              stroke="url(#gradient)"
              strokeWidth="6"
              fill="none"
              strokeLinecap="round"
              className="transition-all duration-300"
              strokeDasharray={`${2 * Math.PI * 64}`}
              strokeDashoffset={`${2 * Math.PI * 64 * (1 - progress / 100)}`}
            />
            <defs>
              <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" />
                <stop offset="50%" stopColor="#a855f7" />
                <stop offset="100%" stopColor="#ec4899" />
              </linearGradient>
            </defs>
          </svg>

          {/* Center content */}
          <div className="absolute inset-0 flex flex-col items-center justify-center z-20">
            <span className="text-3xl font-bold gradient-text">{Math.round(progress)}%</span>
            <span className="text-xs text-gray-500">{elapsedTime}s</span>
          </div>
        </div>
      </div>

      {/* Current step info */}
      <div className="text-center mb-6">
        <h3 className="text-xl font-semibold text-white mb-2">
          {currentStepData.text}
        </h3>
        <p className="text-sm text-gray-400 animate-pulse">
          {currentStepData.subtext}
        </p>
      </div>

      {/* Step indicators */}
      <div className="flex justify-center gap-2 mb-6">
        {steps.map((step, index) => (
          <div
            key={step.id}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              index < currentStep
                ? 'bg-gradient-to-r from-indigo-500 to-purple-500 w-4'
                : index === currentStep
                ? 'bg-indigo-500 w-6'
                : 'bg-white/10 w-4'
            }`}
          />
        ))}
      </div>

      {/* Progress bar */}
      <div className="w-full bg-white/5 rounded-full h-1.5 mb-6 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 rounded-full transition-all duration-300 relative"
          style={{ width: `${progress}%` }}
        >
          <div className="absolute inset-0 bg-white/20 animate-shimmer" />
        </div>
      </div>

      {/* Animated dots */}
      <div className="flex justify-center gap-3 mb-8">
        <span className="w-2.5 h-2.5 bg-indigo-500 rounded-full animate-bounce shadow-lg shadow-indigo-500/50" style={{ animationDelay: '0ms' }} />
        <span className="w-2.5 h-2.5 bg-purple-500 rounded-full animate-bounce shadow-lg shadow-purple-500/50" style={{ animationDelay: '150ms' }} />
        <span className="w-2.5 h-2.5 bg-pink-500 rounded-full animate-bounce shadow-lg shadow-pink-500/50" style={{ animationDelay: '300ms' }} />
      </div>

      {/* Fun fact */}
      <div className="glass-card rounded-xl p-4 text-center">
        <p className="text-sm text-gray-400">
          {funFacts[funFactIndex]}
        </p>
      </div>

      {/* Reassurance message */}
      <p className="text-center text-xs text-gray-500 mt-6">
        Please don&apos;t close this page
      </p>
    </div>
  );
}
