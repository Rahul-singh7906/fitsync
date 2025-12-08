'use client';

import { useState, useEffect } from 'react';

const steps = [
  { id: 1, text: "Getting started", subtext: "Warming up the engines...", duration: 5000 },
  { id: 2, text: "Working on it", subtext: "Good things take time...", duration: 4000 },
  { id: 3, text: "Making magic", subtext: "Sprinkling some fairy dust...", duration: 3000 },
  { id: 4, text: "Almost there", subtext: "Just a few more seconds...", duration: 4000 },
  { id: 5, text: "Hang tight", subtext: "Great things are coming...", duration: 20000 },
  { id: 6, text: "So close", subtext: "You're gonna love this...", duration: 10000 },
  { id: 7, text: "Final touches", subtext: "Polishing up...", duration: 8000 },
  { id: 8, text: "Wrapping up", subtext: "Here it comes...", duration: 6000 },
];

const funFacts = [
  "Good things come to those who wait!",
  "Grab a coffee, we've got this handled",
  "Quality takes time, and we're all about quality",
  "Almost there... patience is a virtue!",
  "Great things are brewing just for you",
];

export default function LoadingSpinner() {
  const [currentStep, setCurrentStep] = useState(0);
  const [progress, setProgress] = useState(0);
  const [funFactIndex, setFunFactIndex] = useState(0);
  const [elapsedTime, setElapsedTime] = useState(0);

  // Progress through steps
  useEffect(() => {
    const totalDuration = steps.reduce((acc, step) => acc + step.duration, 0);
    let elapsed = 0;

    const interval = setInterval(() => {
      elapsed += 100;
      setElapsedTime(Math.floor(elapsed / 1000));

      // Calculate overall progress
      const overallProgress = Math.min((elapsed / totalDuration) * 100, 95);
      setProgress(overallProgress);

      // Determine current step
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

  // Rotate fun facts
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
      <div className="flex justify-center mb-6">
        <div className="relative w-32 h-32">
          {/* Background circle */}
          <svg className="w-full h-full transform -rotate-90">
            <circle
              cx="64"
              cy="64"
              r="56"
              stroke="currentColor"
              strokeWidth="8"
              fill="none"
              className="text-gray-200"
            />
            <circle
              cx="64"
              cy="64"
              r="56"
              stroke="currentColor"
              strokeWidth="8"
              fill="none"
              strokeLinecap="round"
              className="text-primary transition-all duration-300"
              strokeDasharray={`${2 * Math.PI * 56}`}
              strokeDashoffset={`${2 * Math.PI * 56 * (1 - progress / 100)}`}
            />
          </svg>
          {/* Center content */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-primary">{Math.round(progress)}%</span>
            <span className="text-xs text-gray-500">{elapsedTime}s</span>
          </div>
        </div>
      </div>

      {/* Current step info */}
      <div className="text-center mb-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-1">
          {currentStepData.text}
        </h3>
        <p className="text-sm text-gray-500 animate-pulse">
          {currentStepData.subtext}
        </p>
      </div>

      {/* Step indicators */}
      <div className="flex justify-center gap-2 mb-6">
        {steps.map((step, index) => (
          <div
            key={step.id}
            className={`w-2 h-2 rounded-full transition-all duration-300 ${
              index < currentStep
                ? 'bg-green-500'
                : index === currentStep
                ? 'bg-primary w-4'
                : 'bg-gray-300'
            }`}
          />
        ))}
      </div>

      {/* Progress bar */}
      <div className="w-full bg-gray-200 rounded-full h-2 mb-4 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-primary to-purple-500 rounded-full transition-all duration-300 relative"
          style={{ width: `${progress}%` }}
        >
          <div className="absolute inset-0 bg-white/30 animate-shimmer" />
        </div>
      </div>

      {/* Animated dots */}
      <div className="flex justify-center gap-2 mb-6">
        <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
        <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
        <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
      </div>

      {/* Fun fact */}
      <div className="bg-gradient-to-r from-primary/5 to-purple-50 rounded-lg p-4 text-center">
        <p className="text-sm text-gray-600 italic">
          💡 {funFacts[funFactIndex]}
        </p>
      </div>

      {/* Reassurance message */}
      <p className="text-center text-xs text-gray-400 mt-4">
        Please don&apos;t close this page. We&apos;re working on it!
      </p>
    </div>
  );
}
