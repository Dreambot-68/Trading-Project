import { memo } from 'react';
import { BookOpen, Calculator, CalendarClock, CandlestickChart, FileDown } from 'lucide-react';
import type { TabKey } from '../types/desk';

interface NavTabsProps {
  activeTab: TabKey;
  onChangeTab: (tab: TabKey) => void;
  driverCount: number;
  eventCount: number;
  highImpactCount: number;
}

export const NavTabs = memo(function NavTabs({
  activeTab,
  onChangeTab,
  driverCount,
  eventCount,
  highImpactCount,
}: NavTabsProps) {
  const tabs: Array<{
    key: TabKey;
    label: string;
    icon: typeof CandlestickChart;
    badge?: string;
    badgeTone?: 'neutral' | 'bear';
    shortcut: string;
  }> = [
    {
      key: 'chart',
      label: 'Chart & Matrix',
      icon: CandlestickChart,
      badge: String(driverCount),
      badgeTone: 'neutral',
      shortcut: '1',
    },
    {
      key: 'risk',
      label: 'Scalp & Risk',
      icon: Calculator,
      badge: 'XAU',
      badgeTone: 'neutral',
      shortcut: '2',
    },
    {
      key: 'macro',
      label: 'Macro Events',
      icon: CalendarClock,
      badge: `${eventCount} · ${highImpactCount}H`,
      badgeTone: 'bear',
      shortcut: '3',
    },
    {
      key: 'export',
      label: 'Export',
      icon: FileDown,
      badge: 'TXT/CSV',
      badgeTone: 'neutral',
      shortcut: '4',
    },
    {
      key: 'fxssi',
      label: 'FXSSI Order Book Pro',
      icon: BookOpen,
      badge: 'XAU · XAG',
      badgeTone: 'neutral',
      shortcut: '5',
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Desk navigation"
      className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-obsidian-700/95 bg-obsidian-900 p-1 shadow-md shadow-black/20"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.key;

        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChangeTab(tab.key)}
            className={`relative flex shrink-0 items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold tracking-wide transition sm:flex-1 sm:justify-center sm:text-[13px] ${
              isActive
                ? 'bg-obsidian-800 text-[#EDF1F7] shadow-[inset_0_0_0_1px_rgba(229,180,84,0.28)]'
                : 'text-[#8D9BB0] hover:bg-obsidian-800/55 hover:text-[#CBD5E1]'
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 ${isActive ? 'text-gold-500' : 'text-[#6D7B91]'}`}
            />
            <span className="whitespace-nowrap">{tab.label}</span>
            {tab.badge && (
              <span
                className={`hidden rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider md:inline-flex ${
                  isActive
                    ? tab.badgeTone === 'bear'
                      ? 'bg-bear-500/18 text-bear-400'
                      : 'bg-gold-500/15 text-gold-400'
                    : 'bg-obsidian-700/80 text-[#7D8BA1]'
                }`}
              >
                {tab.badge}
              </span>
            )}
            <span className="hidden font-mono text-[10px] text-[#4C586B] lg:inline">
              [{tab.shortcut}]
            </span>
            {isActive && (
              <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-gold-500" />
            )}
          </button>
        );
      })}
    </div>
  );
});
