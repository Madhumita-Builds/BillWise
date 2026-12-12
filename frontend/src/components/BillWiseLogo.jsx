import React from 'react';

export default function BillWiseLogo({
  size = 36,
  showWordmark = true,
  variant = 'dark',
  className = '',
}) {
  const isDark = variant === 'dark';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="64"
          height="64"
          rx="16"
          fill={isDark ? '#0D281C' : '#071A13'}
        />
        <rect
          x="1.5"
          y="1.5"
          width="61"
          height="61"
          rx="14.5"
          stroke="#9BE7B5"
          strokeOpacity="0.24"
          strokeWidth="2"
        />
        {/* Letter B */}
        <path
          d="M19 46V18H33.5C39.3 18 43 21.1 43 25.8C43 28.9 41.2 31.3 38.2 32.3C42 33.2 44.5 36.1 44.5 39.8C44.5 44.7 40.3 46 34 46H19Z"
          stroke="#9BE7B5"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M19 32H34.5"
          stroke="#35B875"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        {/* Circular recurring transaction arc */}
        <path
          d="M46 21C49.5 24.8 51.5 29.8 51.5 35.2C51.5 45.2 43.4 53.3 33.4 53.3C29.5 53.3 25.9 52.1 22.9 50"
          stroke="#35B875"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Upward growth arrow */}
        <path
          d="M41.5 16L49 14.5L47.5 22"
          stroke="#9BE7B5"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {showWordmark && (
        <span
          className={`font-display text-xl font-bold tracking-tight ${
            isDark ? 'text-[#F3F5EC]' : 'text-[#071A13]'
          }`}
        >
          Bill<span className="text-[#35B875]">Wise</span>
        </span>
      )}
    </span>
  );
}
