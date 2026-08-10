import React, { useState, useEffect, useCallback } from 'react';
import { Cluster, K8sNode, K8sPod, K8sDeployment, K8sService, K8sNamespace, K8sEvent, Incident, User, IncidentStatus } from './types';
import { ApiService } from './lib/api';
import { Navbar } from './components/Navbar';
import { Sidebar, NavTab } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ClustersView } from './components/ClustersView';
import { NodesView } from './components/NodesView';
import { WorkloadsView } from './components/WorkloadsView';
import { PodsView } from './components/PodsView';
import { ServicesView } from './components/ServicesView';
import { NamespacesView } from './components/NamespacesView';
import { IncidentsView } from './components/IncidentsView';
import { IncidentDetailModal } from './components/IncidentDetailModal';
import { EventsView } from './components/EventsView';
import { SettingsView } from './components/SettingsView';
import { ConnectClusterModal } from './components/ConnectClusterModal';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [selectedClusterId, setSelectedClusterId] = useState<string>('');
  const [nodes, setNodes] = useState<K8sNode[]>([]);
  const [pods, setPods] = useState<K8sPod[]>([]);
  const [deployments, setDeployments] = useState<K8sDeployment[]>([]);
  const [services, setServices] = useState<K8sService[]>([]);
  const [namespaces, setNamespaces] = useState<K8sNamespace[]>([]);
  const [events, setEvents] = useState<K8sEvent[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [user, setUser] = useState<User | null>(null);

  const [connectionState, setConnectionState] = useState<'Connected' | 'Reconnecting' | 'Disconnected'>('Connected');
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string>('');
  const [activeIncidentDetail, setActiveIncidentDetail] = useState<Incident | null>(null);
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);

  // Fetch all clusters
  const fetchClusters = useCallback(async () => {
    try {
      const data = await ApiService.getClusters();
      setClusters(data);
      if (data.length > 0 && !selectedClusterId) {
        setSelectedClusterId(data[0].id);
      }
    } catch (err) {
      console.error('Failed to fetch clusters:', err);
    }
  }, [selectedClusterId]);

  // Fetch resources for selected cluster
  const fetchClusterResources = useCallback(async (clusterId: string) => {
    if (!clusterId) return;
    try {
      const [n, p, d, s, ns, ev, inc] = await Promise.all([
        ApiService.getNodes(clusterId),
        ApiService.getPods(clusterId),
        ApiService.getDeployments(clusterId),
        ApiService.getServices(clusterId),
        ApiService.getNamespaces(clusterId),
        ApiService.getEvents(clusterId),
        ApiService.getIncidents({ cluster_id: clusterId }),
      ]);

      setNodes(n);
      setPods(p);
      setDeployments(d);
      setServices(s);
      setNamespaces(ns);
      setEvents(ev);
      setIncidents(inc);
      setLastUpdatedTime(new Date().toLocaleTimeString());
    } catch (err) {
      console.error('Failed to fetch cluster resources:', err);
    }
  }, []);

  // Fetch current user
  useEffect(() => {
    ApiService.getCurrentUser().then((res) => setUser(res.user)).catch(console.error);
    fetchClusters();
  }, [fetchClusters]);

  // Sync cluster resources when cluster selection changes
  useEffect(() => {
    if (selectedClusterId) {
      fetchClusterResources(selectedClusterId);
    } else {
      setNodes([]);
      setPods([]);
      setDeployments([]);
      setServices([]);
      setNamespaces([]);
      setEvents([]);
      setIncidents([]);
    }
  }, [selectedClusterId, fetchClusterResources]);

  // Real-time SSE stream subscription
  useEffect(() => {
    const unsubscribe = ApiService.subscribeStream((eventName, data) => {
      if (eventName === 'status') {
        setConnectionState(data.state);
      } else if (['cluster_sync', 'cluster_update', 'incident_created', 'incident_updated', 'cluster_deleted'].includes(eventName)) {
        fetchClusters();
        if (selectedClusterId) {
          fetchClusterResources(selectedClusterId);
        }
      }
    });

    // Fallback polling every 5 seconds
    const interval = setInterval(() => {
      if (selectedClusterId) {
        fetchClusterResources(selectedClusterId);
      } else {
        fetchClusters();
      }
    }, 5000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [selectedClusterId, fetchClusters, fetchClusterResources]);

  const handleUpdateIncidentStatus = async (id: string, status: IncidentStatus, note?: string) => {
    try {
      const updated = await ApiService.updateIncidentStatus(id, status, note);
      setActiveIncidentDetail(updated);
      if (selectedClusterId) fetchClusterResources(selectedClusterId);
    } catch (e) {
      console.error('Failed to update incident status:', e);
    }
  };

  const handleTriggerAiDiagnosis = async (id: string) => {
    const analysis = await ApiService.triggerAiDiagnosis(id);
    if (activeIncidentDetail && activeIncidentDetail.incident_id === id) {
      setActiveIncidentDetail({
        ...activeIncidentDetail,
        ai_analysis: analysis,
      });
    }
    if (selectedClusterId) fetchClusterResources(selectedClusterId);
    return analysis;
  };

  const handleTriggerTestFailure = async (scenario: 'broken_deployment' | 'crashloop') => {
    try {
      const res = await ApiService.triggerTestScenario(selectedClusterId || 'cluster-demo', scenario);
      await fetchClusters();
      if (res.incidentId) {
        const inc = await ApiService.getIncident(res.incidentId);
        if (inc) setActiveIncidentDetail(inc);
      }
      if (selectedClusterId) fetchClusterResources(selectedClusterId);
    } catch (e) {
      console.error('Trigger failure error:', e);
    }
  };

  const handleDeleteCluster = async (id: string) => {
    try {
      await ApiService.deleteCluster(id);
      setSelectedClusterId('');
      fetchClusters();
    } catch (e) {
      console.error('Failed to delete cluster:', e);
    }
  };

  const selectedCluster = clusters.find((c) => c.id === selectedClusterId) || clusters[0];
  const openIncidentsCount = incidents.filter((i) => i.status !== 'RESOLVED').length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col selection:bg-cyan-500 selection:text-white">
      {/* Top Header */}
      <Navbar
        clusters={clusters}
        selectedClusterId={selectedClusterId}
        onSelectCluster={setSelectedClusterId}
        connectionState={connectionState}
        lastUpdatedTime={lastUpdatedTime}
        user={user}
        onOpenConnectModal={() => setIsConnectModalOpen(true)}
        onTriggerTestFailure={handleTriggerTestFailure}
        openIncidentsCount={openIncidentsCount}
      />

      {/* Main Content Area with Sidebar */}
      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          openIncidentsCount={openIncidentsCount}
          podCount={pods.length}
          nodeCount={nodes.length}
        />

        <main className="flex-1 overflow-y-auto bg-slate-950/90">
          {activeTab === 'dashboard' && (
            <DashboardView
              cluster={selectedCluster}
              nodes={nodes}
              pods={pods}
              deployments={deployments}
              services={services}
              events={events}
              incidents={incidents}
              onNavigateTab={setActiveTab}
              onOpenIncidentDetail={setActiveIncidentDetail}
              onOpenConnectModal={() => setIsConnectModalOpen(true)}
              onTriggerTestFailure={handleTriggerTestFailure}
            />
          )}

          {activeTab === 'clusters' && (
            <ClustersView
              clusters={clusters}
              selectedClusterId={selectedClusterId}
              onSelectCluster={setSelectedClusterId}
              nodes={nodes}
              pods={pods}
              deployments={deployments}
              services={services}
              onOpenConnectModal={() => setIsConnectModalOpen(true)}
              onDeleteCluster={handleDeleteCluster}
            />
          )}

          {activeTab === 'nodes' && (
            <NodesView
              nodes={nodes}
              pods={pods}
              events={events}
              incidents={incidents}
            />
          )}

          {activeTab === 'workloads' && (
            <WorkloadsView deployments={deployments} incidents={incidents} />
          )}

          {activeTab === 'pods' && (
            <PodsView
              pods={pods}
              events={events}
              incidents={incidents}
              onOpenIncidentDetail={setActiveIncidentDetail}
            />
          )}

          {activeTab === 'services' && <ServicesView services={services} />}

          {activeTab === 'namespaces' && (
            <NamespacesView namespaces={namespaces} pods={pods} />
          )}

          {activeTab === 'incidents' && (
            <IncidentsView
              incidents={incidents}
              onOpenIncidentDetail={setActiveIncidentDetail}
              onTriggerTestFailure={handleTriggerTestFailure}
            />
          )}

          {activeTab === 'events' && <EventsView events={events} />}

          {activeTab === 'settings' && (
            <SettingsView
              user={user}
              onTriggerTestFailure={handleTriggerTestFailure}
              onOpenConnectModal={() => setIsConnectModalOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Incident Detail Modal */}
      {activeIncidentDetail && (
        <IncidentDetailModal
          incident={activeIncidentDetail}
          onClose={() => setActiveIncidentDetail(null)}
          onUpdateStatus={handleUpdateIncidentStatus}
          onTriggerAiDiagnosis={handleTriggerAiDiagnosis}
        />
      )}

      {/* Connect Cluster / Agent Registration Modal */}
      {isConnectModalOpen && (
        <ConnectClusterModal
          onClose={() => setIsConnectModalOpen(false)}
          onSuccess={() => {
            fetchClusters();
            setIsConnectModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
