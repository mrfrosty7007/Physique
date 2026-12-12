import type { ReactNode } from 'react';
import {
  CalendarRange,
  Columns2,
  Home,
  Plus,
  Settings,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type { NavTab, StorageMode } from '../types/physique';

interface AppShellProps {
  activeTab: NavTab;
  photoCount: number;
  storageMode: StorageMode;
  isOnline?: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenUpload: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  desktopLabel: string;
  mobileLabel: string;
  icon: typeof Home;
}> = [
  { id: 'dashboard', desktopLabel: 'Dashboard', mobileLabel: 'Home', icon: Home },
  { id: 'timeline', desktopLabel: 'Progress Timeline', mobileLabel: 'Timeline', icon: CalendarRange },
  { id: 'compare', desktopLabel: 'Compare Photos', mobileLabel: 'Compare', icon: Columns2 },
  { id: 'settings', desktopLabel: 'Settings', mobileLabel: 'Settings', icon: Settings },
];

export function AppShell({
  activeTab,
  photoCount,
  storageMode,
  isOnline = true,
  onNavigate,
  onOpenUpload,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-zinc-100">
      {/* Desktop Sidebar (secondary on desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-white/[0.08] bg-[#0B0B0E] lg:flex">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-[#141418]">
            <span className="text-sm font-bold tracking-tight text-white">
              P<span className="text-[#22E58A]">.</span>
            </span>
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">Physique</p>
            <p className="text-[11px] text-zinc-500">Progress Tracker</p>
          </div>
        </div>

        <div className="px-3.5 pb-3">
          <button
            type="button"
            onClick={onOpenUpload}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#22E58A] px-3.5 py-2.5 text-sm font-semibold text-[#04130B] transition hover:bg-[#1cd47d]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Upload Photos
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-white/[0.07] text-white'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-[#22E58A]' : 'text-zinc-500'}`}
                  />
                  {item.desktopLabel}
                </span>
                {item.id === 'timeline' && photoCount > 0 && (
                  <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 tabular-nums text-[11px] text-zinc-400">
                    {photoCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/[0.07] px-4 py-3.5">
          <div className="flex items-center gap-2 text-[11px] text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#22E58A]" />
            <span className="truncate">
              {storageMode === 'supabase' ? 'Private Cloud RLS' : 'Local Private Vault'}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header with Safe Area Top */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/92 pt-[env(safe-area-inset-top)] backdrop-blur-md lg:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.1] bg-[#141418]">
              <span className="text-xs font-bold text-white">
                P<span className="text-[#22E58A]">.</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-white">
                Physique
              </span>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                  <WifiOff className="h-2.5 w-2.5" />
                  Offline
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#22E58A] px-3.5 py-2 text-xs font-semibold text-[#04130B] transition active:scale-95 hover:bg-[#1cd47d]"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Add Photo
          </button>
        </div>
      </header>

      {/* Main Content Canvas with safe-area bottom clearance */}
      <main className="pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-10 lg:pl-60">
        {!isOnline && (
          <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3.5 py-2 text-xs text-amber-200">
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span>
                You are offline. App shell is available; cloud photo sync requires a network connection.
              </span>
            </div>
          </div>
        )}
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>

      {/* Fixed Android-Ready Bottom Navigation with Safe Area Inset */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-[#0B0B0E]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-transform active:scale-95 ${
                  active ? 'text-[#22E58A]' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-[#22E58A]/12' : 'bg-transparent'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
