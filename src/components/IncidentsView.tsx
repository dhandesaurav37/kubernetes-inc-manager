import React, { useState } from 'react';
import { Incident, IncidentSeverity, IncidentStatus } from '../types';
import { AlertOctagon, Search, Filter, AlertTriangle, CheckCircle2, Clock, Terminal } from 'lucide-react';

interface IncidentsViewProps {
  incidents: Incident[];
  onOpenIncidentDetail: (incident: Incident) => void;
  onTriggerTestFailure: (scenario: 'broken_deployment' | 'crashloop') => void;
}

export const IncidentsView: React.FC<IncidentsViewProps> = ({
  incidents,
  onOpenIncidentDetail,
  onTriggerTestFailure,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ACTIVE');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');

  const filtered = incidents.filter((inc) => {
    const matchesSearch =
      inc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inc.resource_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inc.namespace.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inc.category.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === 'ALL'
        ? true
        : statusFilter === 'ACTIVE'
        ? inc.status !== 'RESOLVED'
        : inc.status === statusFilter;

    const matchesSeverity = severityFilter === 'ALL' || inc.severity === severityFilter;

    return matchesSearch && matchesStatus && matchesSeverity;
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-100">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide flex items-center space-x-2">
            <AlertOctagon className="w-5 h-5 text-rose-400" />
            <span>Operational Incidents ({incidents.length})</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Automated cluster incident detection, event correlation, root cause diagnosis, and recovery history
          </p>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search incidents..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-slate-900 border border-slate-800 text-xs rounded-lg pl-9 pr-3 py-2 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 w-44 sm:w-56"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-900 border border-slate-800 text-xs rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500 cursor-pointer"
          >
            <option value="ACTIVE">Active Only</option>
            <option value="OPEN">OPEN</option>
            <option value="INVESTIGATING">INVESTIGATING</option>
            <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="ALL">All Statuses</option>
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="bg-slate-900 border border-slate-800 text-xs rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500 cursor-pointer"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>
        </div>
      </div>

      {/* Incidents Table */}
      {filtered.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
          <h3 className="text-base font-bold text-white">No Incidents Found</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            No incidents match your filter. You can trigger a real Kubernetes failure scenario to test detection.
          </p>
          <button
            onClick={() => onTriggerTestFailure('broken_deployment')}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-amber-950 text-amber-300 border border-amber-800 hover:bg-amber-900 inline-flex items-center space-x-2 transition cursor-pointer"
          >
            <Terminal className="w-4 h-4 text-amber-400" />
            <span>Trigger Test Failure</span>
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-slate-900 border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase text-[10px] tracking-wider font-semibold">
              <tr>
                <th className="p-3.5">Incident ID</th>
                <th className="p-3.5">Title & Category</th>
                <th className="p-3.5">Severity</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Resource</th>
                <th className="p-3.5">Namespace</th>
                <th className="p-3.5">Occurrences</th>
                <th className="p-3.5">Detected</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono text-slate-200">
              {filtered.map((inc) => (
                <tr
                  key={inc.incident_id}
                  onClick={() => onOpenIncidentDetail(inc)}
                  className="hover:bg-slate-800/50 transition cursor-pointer group"
                >
                  <td className="p-3.5 font-bold text-cyan-400">{inc.incident_id}</td>
                  <td className="p-3.5 font-sans">
                    <div className="font-bold text-slate-100 group-hover:text-cyan-300 transition">
                      {inc.title}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">{inc.category}</div>
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                        inc.severity === 'CRITICAL'
                          ? 'bg-rose-950 text-rose-300 border border-rose-800'
                          : inc.severity === 'HIGH'
                          ? 'bg-amber-950 text-amber-300 border border-amber-800'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {inc.severity}
                    </span>
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                        inc.status === 'RESOLVED'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-cyan-950 text-cyan-300 border border-cyan-800'
                      }`}
                    >
                      {inc.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-slate-300">
                    {inc.resource_kind}/{inc.resource_name}
                  </td>
                  <td className="p-3.5 text-slate-400 font-sans">{inc.namespace}</td>
                  <td className="p-3.5 text-slate-300">{inc.occurrences}</td>
                  <td className="p-3.5 text-slate-500 text-[11px]">
                    {new Date(inc.detected_at).toLocaleTimeString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
