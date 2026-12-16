import React from 'react';

interface IconProps {
  className?: string;
}

export const HomeIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 10.5L12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19v-8.5z"
      fill="currentColor"
      fillOpacity="0.15"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M9.5 20.5V14.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const DiaryIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="5"
      y="3.5"
      width="14"
      height="17"
      rx="2.5"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <path
      d="M9 3.5v17M12.5 8.5h3.5M12.5 12h3.5M12.5 15.5h2.5"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

export const CalendarCheckIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="3.5"
      y="5"
      width="17"
      height="15.5"
      rx="2.5"
      fill="currentColor"
      fillOpacity="0.15"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <path
      d="M8 3.5V6.5M16 3.5V6.5M3.5 9.5h17"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <path
      d="M9 14.75l2 2 4-4"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const BellIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M6.5 16.5h11l-1.2-2.2a5.5 5.5 0 0 1-.7-2.7V10a3.6 3.6 0 0 0-7.2 0v1.6a5.5 5.5 0 0 1-.7 2.7L6.5 16.5z"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M10 19a2.2 2.2 0 0 0 4 0M12 4.5v1.8"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

export const CameraIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 8.5A2.5 2.5 0 0 1 7 6h1.6l1.2-1.8a1.5 1.5 0 0 1 1.25-.7h1.9a1.5 1.5 0 0 1 1.25.7L15.4 6H17a2.5 2.5 0 0 1 2.5 2.5v8.5A2.5 2.5 0 0 1 17 19.5H7A2.5 2.5 0 0 1 4.5 17V8.5z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <circle
      cx="12"
      cy="12.5"
      r="3.25"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.75"
    />
  </svg>
);

export const OverviewIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="4" width="7" height="7" rx="1.8" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
    <rect x="13" y="4" width="7" height="7" rx="1.8" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
    <rect x="4" y="13" width="7" height="7" rx="1.8" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
    <rect x="13" y="13" width="7" height="7" rx="1.8" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
  </svg>
);

export const UsersIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="9.5" cy="8.5" r="3" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
    <path
      d="M4.5 18.5c0-2.6 2.2-4.5 5-4.5s5 1.9 5 4.5"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <circle cx="16.5" cy="9.5" r="2.2" stroke="currentColor" strokeWidth="1.75" />
    <path d="M16.5 14.5c2 0 3.5 1.4 3.5 3.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);

export const EyeIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="2.75" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.75" />
  </svg>
);

export const PlusPostIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="4"
      y="4"
      width="16"
      height="16"
      rx="3.5"
      fill="currentColor"
      fillOpacity="0.15"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <path d="M12 8.5v7M8.5 12h7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);
