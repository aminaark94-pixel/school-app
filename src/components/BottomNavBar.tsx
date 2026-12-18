import React from 'react';
import type { AppModule } from './Navbar';
import type { UserRole } from '../types';
import {
  BellIcon,
  CalendarCheckIcon,
  CameraIcon,
  DiaryIcon,
  EyeIcon,
  HomeIcon,
  OverviewIcon,
  PlusPostIcon,
  UsersIcon,
} from './icons/DuotoneIcons';

interface BottomNavBarProps {
  role?: UserRole;
  activeModule: AppModule;
  onNavigate: (module: AppModule) => void;
  onCenterFabClick?: () => void;
}

interface NavSlot {
  label: string;
  target: AppModule;
  icon: React.FC<{ className?: string }>;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  role,
  activeModule,
  onNavigate,
  onCenterFabClick,
}) => {
  const effectiveRole = role === 'teacher' || role === 'admin' ? role : 'parent';

  const config: Record<
    'parent' | 'teacher' | 'admin',
    {
      left: [NavSlot, NavSlot];
      fab: { label: string; target: AppModule; icon: React.FC<{ className?: string }> };
      right: [NavSlot, NavSlot];
    }
  > = {
    parent: {
      left: [
        { label: 'Home', target: 'portal', icon: HomeIcon },
        { label: 'Diary Pics', target: 'diary', icon: DiaryIcon },
      ],
      fab: { label: 'Diary Pics', target: 'diary', icon: DiaryIcon },
      right: [
        { label: 'Notices', target: 'communication', icon: BellIcon },
        { label: 'Attendance', target: 'attendance', icon: CalendarCheckIcon },
      ],
    },
    teacher: {
      left: [
        { label: 'Today', target: 'portal', icon: HomeIcon },
        { label: 'Attendance', target: 'attendance', icon: CalendarCheckIcon },
      ],
      fab: { label: 'Post Diary', target: 'diary', icon: CameraIcon },
      right: [
        { label: 'Post Diary', target: 'diary', icon: PlusPostIcon },
        { label: 'Notices', target: 'communication', icon: BellIcon },
      ],
    },
    admin: {
      left: [
        { label: 'Overview', target: 'portal', icon: OverviewIcon },
        { label: 'Teachers', target: 'teacher-progress', icon: UsersIcon },
      ],
      fab: { label: 'Notice', target: 'communication', icon: BellIcon },
      right: [
        { label: 'Views', target: 'parents-report', icon: EyeIcon },
        { label: 'Notices', target: 'communication', icon: BellIcon },
      ],
    },
  };

  const slots = config[effectiveRole];
  const FabIcon = slots.fab.icon;

  const renderSlot = (slot: NavSlot) => {
    const Icon = slot.icon;
    const isActive = activeModule === slot.target;
    return (
      <button
        key={`${slot.label}-${slot.target}`}
        type="button"
        onClick={() => onNavigate(slot.target)}
        aria-current={isActive ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 py-2 px-1 transition cursor-pointer ${
          isActive ? 'text-[#1D74C6]' : 'text-[#64748B] hover:text-[#0F172A]'
        }`}
      >
        <Icon className="w-5 h-5" />
        <span className={`text-[11px] leading-tight whitespace-nowrap ${isActive ? 'font-bold' : 'font-medium'}`}>
          {slot.label}
        </span>
      </button>
    );
  };

  return (
    <nav
      data-tour="primary-navigation"
      aria-label="Bottom navigation"
      className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#F1F5F9] shadow-[0_-4px_20px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-5 items-center h-16 px-2">
        {renderSlot(slots.left[0])}
        {renderSlot(slots.left[1])}

        {/* Elevated Center FAB */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              if (onCenterFabClick) onCenterFabClick();
              else onNavigate(slots.fab.target);
            }}
            aria-label={slots.fab.label}
            className="-mt-6 w-14 h-14 rounded-full bg-[#1D74C6] hover:bg-[#1662AB] text-white shadow-[0_8px_20px_rgba(29,116,198,0.38)] ring-4 ring-[#F7F9FC] flex items-center justify-center transition active:scale-95 cursor-pointer"
          >
            <FabIcon className="w-6 h-6 text-white" />
          </button>
        </div>

        {renderSlot(slots.right[0])}
        {renderSlot(slots.right[1])}
      </div>
    </nav>
  );
};
