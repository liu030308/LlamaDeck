import React from 'react';
import {
  Home,
  Layers,
  PlayCircle,
  Activity,
  Boxes,
  Cpu,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type { NavTab, ServerStatus } from '../types';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  serverStatus: ServerStatus;
  hasUpdate?: boolean;
}

const PRIMARY_ITEMS: Array<{ id: NavTab; label: string; icon: React.ElementType }> = [
  { id: 'home', label: '首頁', icon: Home },
  { id: 'models', label: '模型', icon: Layers },
  { id: 'run', label: '運行', icon: PlayCircle },
];

const OTHER_ITEMS: Array<{ id: NavTab; label: string; icon: React.ElementType }> = [
  { id: 'monitor', label: '監測', icon: Activity },
  { id: 'environment', label: '環境', icon: Boxes },
  { id: 'hardware', label: '硬體', icon: Cpu },
  { id: 'settings', label: '設置', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  serverStatus,
  hasUpdate = false,
}) => {
  const renderButton = (item: { id: NavTab; label: string; icon: React.ElementType }) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    const showBadge = item.id === 'settings' && hasUpdate;
    return (
      <button
        key={item.id}
        onClick={() => onSelectTab(item.id)}
        title={collapsed ? item.label : undefined}
        className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
          isActive
            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 shadow-sm'
            : 'text-[#9aa3b2] hover:text-[#e5e7eb] hover:bg-[#202530] border border-transparent'
        } ${collapsed ? 'justify-center px-0' : ''}`}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" />
        {!collapsed && <span className="truncate">{item.label}</span>}
        {showBadge && (
          <span
            className={`${
              collapsed ? 'absolute top-2 right-3' : 'ml-auto'
            } w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]`}
            title="有新版本可用"
          />
        )}
      </button>
    );
  };

  const isRunning = serverStatus.state === 'running';
  const isStarting = serverStatus.state === 'starting';

  return (
    <aside
      className={`${
        collapsed ? 'w-[72px]' : 'w-[220px]'
      } bg-[#171a21] border-r border-[#232730] flex flex-col justify-between transition-all duration-200 shrink-0 select-none`}
    >
      <div className="p-3.5">
        {/* Brand header */}
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between'} mb-6 px-1`}>
          {!collapsed && (
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 flex items-center justify-center font-bold text-white text-sm shadow-md shadow-blue-500/20">
                L
              </div>
              <span className="text-base font-bold tracking-tight text-sky-400">LlamaDeck</span>
            </div>
          )}
          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg text-[#7c8596] hover:text-white hover:bg-[#232834] transition-colors cursor-pointer"
            title={collapsed ? '展開側邊欄' : '收合側邊欄'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Primary Nav */}
        <nav className="space-y-1">{PRIMARY_ITEMS.map(renderButton)}</nav>

        {/* Secondary section label */}
        <div className={`mt-6 mb-2 ${collapsed ? 'text-center' : 'px-3'}`}>
          <span className="text-[11px] font-medium text-[#5c6575] tracking-wider">
            {collapsed ? '•••' : '其他'}
          </span>
        </div>
        <nav className="space-y-1">{OTHER_ITEMS.map(renderButton)}</nav>
      </div>

      {/* Bottom Engine Status Indicator */}
      <div className="p-3 border-t border-[#232730]">
        <button
          onClick={() => onSelectTab('run')}
          className={`w-full rounded-xl bg-[#11141a] border border-[#242935] p-2.5 flex items-center ${
            collapsed ? 'justify-center' : 'gap-2.5'
          } hover:border-[#323a4b] transition-colors cursor-pointer`}
          title={isRunning ? `運行中: ${serverStatus.modelName}` : 'llama-server 未運行'}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isRunning
                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                : isStarting
                ? 'bg-amber-400 animate-pulse'
                : 'bg-[#4b5563]'
            }`}
          />
          {!collapsed && (
            <div className="min-w-0 text-left">
              <div className="text-xs font-medium text-[#d1d5db] truncate">
                {isRunning ? '模型運行中' : isStarting ? '正在啟動...' : '引擎待機中'}
              </div>
              <div className="text-[11px] text-[#6b7280] truncate">
                {isRunning ? serverStatus.modelName : '點擊前往運行頁'}
              </div>
            </div>
          )}
        </button>
      </div>
    </aside>
  );
};
