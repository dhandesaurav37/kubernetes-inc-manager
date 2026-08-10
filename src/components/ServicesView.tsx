import React from 'react';
import { K8sService } from '../types';
import { Network, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface ServicesViewProps {
  services: K8sService[];
}

export const ServicesView: React.FC<ServicesViewProps> = ({ services }) => {
  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-100">
      <div className="pb-4 border-b border-slate-800">
        <h1 className="text-xl font-bold text-white tracking-wide flex items-center space-x-2">
          <Network className="w-5 h-5 text-emerald-400" />
          <span>Kubernetes Services ({services.length})</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Internal Cluster IPs, NodePorts, LoadBalancers, and Backing Pod Endpoint Health
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl bg-slate-900 border border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase text-[10px] tracking-wider font-semibold">
            <tr>
              <th className="p-3.5">Namespace</th>
              <th className="p-3.5">Service Name</th>
              <th className="p-3.5">Type</th>
              <th className="p-3.5">Cluster IP</th>
              <th className="p-3.5">Ports</th>
              <th className="p-3.5">Endpoints Health</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 font-mono text-slate-200">
            {services.map((svc) => (
              <tr key={svc.uid} className="hover:bg-slate-800/40 transition">
                <td className="p-3.5 text-slate-400 font-sans">{svc.namespace}</td>
                <td className="p-3.5 font-bold text-slate-100">{svc.name}</td>
                <td className="p-3.5 text-slate-300">{svc.type}</td>
                <td className="p-3.5 text-slate-300">{svc.clusterIP}</td>
                <td className="p-3.5 text-slate-300">
                  {svc.ports.map((p) => `${p.port}:${p.targetPort}/${p.protocol}`).join(', ')}
                </td>
                <td className="p-3.5">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                      svc.hasHealthyEndpoints
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                        : 'bg-rose-950 text-rose-300 border border-rose-800'
                    }`}
                  >
                    {svc.hasHealthyEndpoints ? 'Healthy Endpoints' : 'No Endpoints'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
