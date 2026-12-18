/**
 * Central School Branding Configuration
 *
 * Update the school name, short initials/monogram, address, or palette here
 * in one place to reflect across the entire application.
 */
export const SCHOOL_BRANDING = {
  name: 'High Star School',
  shortInitials: 'HS',
  address: '[APNA SCHOOL ADDRESS YAHAN LIKHEIN]',
  colors: {
    primary: '#1D74C6',
    secondary: '#38A13C',
    alert: '#E11D48',
    bg: '#F7F9FC',
    surface: '#FFFFFF',
    border: '#F1F5F9',
    ink: '#0F172A',
    muted: '#64748B',
  },
} as const;

export const SCHOOL_CLASSES = [
  'Nursery',
  'KG-1',
  'KG-2',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
] as const;
