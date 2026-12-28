import React from "react";

interface HarmonicLogoMarkProps {
  className?: string;
  /** Render just the white H waveform glyph without the green squircle container */
  glyphOnly?: boolean;
}

export const HarmonicLogoMark: React.FC<HarmonicLogoMarkProps> = ({
  className = "w-7 h-7",
  glyphOnly = false,
}) => {
  if (glyphOnly) {
    return (
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        {/* Left stem */}
        <line
          x1="28"
          y1="23"
          x2="28"
          y2="77"
          stroke="currentColor"
          strokeWidth="9.5"
          strokeLinecap="round"
        />
        {/* Right stem */}
        <line
          x1="72"
          y1="23"
          x2="72"
          y2="77"
          stroke="currentColor"
          strokeWidth="9.5"
          strokeLinecap="round"
        />
        {/* Smooth continuous sine-wave crossbar */}
        <path
          d="M28 50 C34.5 34, 43.5 34, 50 50 C56.5 66, 65.5 66, 72 50"
          stroke="currentColor"
          strokeWidth="9.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Harmonic"
    >
      <defs>
        <linearGradient id="harmonic-squircle-grad" x1="8" y1="92" x2="92" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#126D65" />
          <stop offset="48%" stopColor="#14B866" />
          <stop offset="100%" stopColor="#28DE6B" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="26" fill="url(#harmonic-squircle-grad)" />
      {/* Left stem */}
      <line
        x1="28"
        y1="23"
        x2="28"
        y2="77"
        stroke="#FFFFFF"
        strokeWidth="9"
        strokeLinecap="round"
      />
      {/* Right stem */}
      <line
        x1="72"
        y1="23"
        x2="72"
        y2="77"
        stroke="#FFFFFF"
        strokeWidth="9"
        strokeLinecap="round"
      />
      {/* Smooth continuous sine-wave crossbar */}
      <path
        d="M28 50 C34.5 34, 43.5 34, 50 50 C56.5 66, 65.5 66, 72 50"
        stroke="#FFFFFF"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
