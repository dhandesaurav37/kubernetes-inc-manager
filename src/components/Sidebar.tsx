import React from 'react';
import {
  LayoutDashboard,
  Server,
  Cpu,
  Layers,
  Box,
  Network,
  FolderGit2,
  AlertOctagon,
  Activity,
  Settings,
} from 'lucide-react';

export type NavTab =
  | 'dashboard'
  | 'clusters'
  | 'nodes'
  | 'workloads'
  | 'pods'
  | 'services'
  | 'namespaces'
  | 'incidents'
  | 'events'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  openIncidentsCount: number;
  podCount: number;
  nodeCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  openIncidentsCount,
  podCount,
  nodeCount,
}) => {
  const navItems = [
    { id: 'dashboard' as NavTab, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'clusters' as NavTab, label: 'Clusters', icon: Server },
    { id: 'nodes' as NavTab, label: 'Nodes', icon: Cpu, badge: nodeCount > 0 ? String(nodeCount) : undefined },
    { id: 'workloads' as NavTab, label: 'Workloads', icon: Layers },
    { id: 'pods' as NavTab, label: 'Pods', icon: Box, badge: podCount > 0 ? String(podCount) : undefined },
    { id: 'services' as NavTab, label: 'Services', icon: Network },
    { id: 'namespaces' as NavTab, label: 'Namespaces', icon: FolderGit2 },
    {
      id: 'incidents' as NavTab,
      label: 'Incidents',
      icon: AlertOctagon,
      badge: openIncidentsCount > 0 ? String(openIncidentsCount) : undefined,
      badgeColor: 'bg-rose-600 text-white font-bold animate-pulse',
    },
    { id: 'events' as NavTab, label: 'Events', icon: Activity },
    { id: 'settings' as NavTab, label: 'Settings', icon: Settings },
  ];

  return (
    <aside className="w-64 bg-slate-900/95 border-r border-slate-800/80 flex flex-col justify-between shrink-0 select-none">
      <div className="py-4 px-3 space-y-1">
        <div className="px-3 pb-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
          Operations Navigation
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                isActive
                  ? 'bg-cyan-950/70 text-cyan-300 border border-cyan-800/60 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center space-x-3">
                <Icon
                  className={`w-4 h-4 ${
                    isActive ? 'text-cyan-400' : 'text-slate-500 group-hover:text-slate-300'
                  }`}
                />
                <span>{item.label}</span>
              </div>
              {item.badge && (
                <span
                  className={`px-2 py-0.5 text-[10px] rounded-full font-bold ${
                    item.badgeColor || 'bg-slate-800 text-slate-300 border border-slate-700'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Footer Info */}
      <div className="p-4 border-t border-slate-800/80 text-[11px] text-slate-500 bg-slate-950/40">
        <div className="flex items-center justify-between text-slate-400 font-mono text-[10px] mb-1">
          <span>SkyOps Core</span>
          <span className="text-cyan-400">v1.0.2</span>
        </div>
        <p className="text-[10px] leading-relaxed text-slate-500">
          Continuous Watcher Engine Active. Self-hosted Agent Connected.
        </p>
      </div>
    </aside>
  );
};
