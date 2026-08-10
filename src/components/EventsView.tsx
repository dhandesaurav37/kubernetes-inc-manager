import React, { useState } from 'react';
import { K8sEvent } from '../types';
import { Activity, Search, Filter } from 'lucide-react';

interface EventsViewProps {
  events: K8sEvent[];
}

export const EventsView: React.FC<EventsViewProps> = ({ events }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const filteredEvents = events.filter((e) => {
    const matchesSearch =
      e.message.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.reason.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.involvedObject.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.namespace.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = typeFilter === 'ALL' || e.type === typeFilter;

    return matchesSearch && matchesType;
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-100">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide flex items-center space-x-2">
            <Activity className="w-5 h-5 text-cyan-400" />
            <span>Kubernetes Event Stream ({events.length})</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time cluster events stream captured by SkyOps Agent watcher
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search events..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-slate-900 border border-slate-800 text-xs rounded-lg pl-9 pr-3 py-2 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 w-48 sm:w-60"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-slate-900 border border-slate-800 text-xs rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500 cursor-pointer"
          >
            <option value="ALL">All Types</option>
            <option value="Warning">Warning Only</option>
            <option value="Normal">Normal Only</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl bg-slate-900 border border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase text-[10px] tracking-wider font-semibold">
            <tr>
              <th className="p-3.5">Type</th>
              <th className="p-3.5">Reason</th>
              <th className="p-3.5">Involved Object</th>
              <th className="p-3.5">Namespace</th>
              <th className="p-3.5">Message</th>
              <th className="p-3.5">Count</th>
              <th className="p-3.5">Last Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 font-mono text-slate-200">
            {filteredEvents.map((ev, idx) => (
              <tr key={ev.uid || idx} className="hover:bg-slate-800/40 transition">
                <td className="p-3.5">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                      ev.type === 'Warning'
                        ? 'bg-rose-950 text-rose-300 border border-rose-800'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {ev.type}
                  </span>
                </td>
                <td className="p-3.5 font-bold text-slate-100">{ev.reason}</td>
                <td className="p-3.5 text-slate-300">
                  {ev.involvedObject.kind}/{ev.involvedObject.name}
                </td>
                <td className="p-3.5 text-slate-400 font-sans">{ev.namespace}</td>
                <td className="p-3.5 text-slate-300 max-w-md truncate" title={ev.message}>
                  {ev.message}
                </td>
                <td className="p-3.5 text-slate-400">{ev.count}</td>
                <td className="p-3.5 text-slate-500 text-[11px]">
                  {new Date(ev.lastTimestamp).toLocaleTimeString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
