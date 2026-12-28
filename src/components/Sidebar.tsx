import { CarFront, LogOut, Menu, Radio, Settings2, Users, X } from 'lucide-react';
import { useState } from 'react';
import type { PanelTab } from '../types';

interface SidebarProps {
  activeTab: PanelTab;
  onSelectTab: (tab: PanelTab) => void;
  onlineDriversCount: number;
  activeTripsCount: number;
  pendingApprovalsCount: number;
  isLiveFirestore: boolean;
  onOpenSetup: () => void;
  onSignOut: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  onlineDriversCount,
  activeTripsCount,
  pendingApprovalsCount,
  isLiveFirestore,
  onOpenSetup,
  onSignOut,
}: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{
    id: PanelTab;
    label: string;
    shortLabel: string;
    icon: typeof Radio;
    meta: string;
  }> = [
    {
      id: 'dispatch',
      label: 'Create Booking',
      shortLabel: 'Dispatch',
      icon: Radio,
      meta: `${onlineDriversCount} online`,
    },
    {
      id: 'trips',
      label: 'Live Trips',
      shortLabel: 'Trips',
      icon: CarFront,
      meta: `${activeTripsCount} active`,
    },
    {
      id: 'drivers',
      label: 'Drivers & Codes',
      shortLabel: 'Drivers',
      icon: Users,
      meta:
        pendingApprovalsCount > 0
          ? `${pendingApprovalsCount} pending`
          : 'All reviewed',
    },
  ];

  const handleSelect = (tab: PanelTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  return (
    <>
      {/* Mobile compact top bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-slate-200 px-4 h-14 flex items-center justify-between gap-4">
        <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Get Taxi Dispatch
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile slide-down nav */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-x-0 top-14 z-30 bg-white border-b border-slate-200 p-4 shadow-sm">
          <nav aria-label="Main navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0f172a] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {item.label}
                  </span>
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isActive ? 'text-amber-300' : 'text-slate-500'
                    }`}
                  >
                    {item.meta}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenSetup();
              }}
              className="px-3 py-2 rounded-lg text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              Firestore Setup
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-3 py-2 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Lock Panel
            </button>
          </div>
        </div>
      )}

      {/* Desktop persistent left sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[252px] lg:shrink-0 bg-white border-r border-slate-200 min-h-screen sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Get Taxi Dispatch
          </span>
        </div>

        <nav aria-label="Main navigation" className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  isActive
                    ? 'bg-[#0f172a] text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-amber-400' : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`text-xs font-mono tabular-nums shrink-0 ${
                    isActive
                      ? 'text-slate-300'
                      : item.id === 'drivers' && pendingApprovalsCount > 0
                      ? 'text-amber-700 font-semibold'
                      : 'text-slate-500'
                  }`}
                >
                  {item.id === 'dispatch'
                    ? onlineDriversCount
                    : item.id === 'trips'
                    ? activeTripsCount
                    : pendingApprovalsCount}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2">
          <button
            type="button"
            onClick={onOpenSetup}
            className="w-full px-3.5 py-2 rounded-lg text-left text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors flex items-center justify-between gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <span className="inline-flex items-center gap-2">
              <Settings2 className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
              Firebase Setup
            </span>
            <span
              className={`font-mono ${
                isLiveFirestore ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isLiveFirestore ? 'Live' : 'Preview'}
            </span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full px-3.5 py-2 rounded-lg text-left text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 transition-colors flex items-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Lock Admin Panel
          </button>
        </div>
      </aside>
    </>
  );
}
