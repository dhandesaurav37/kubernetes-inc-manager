import { Cluster, K8sNode, K8sNamespace, K8sPod, K8sDeployment, K8sService, K8sEvent, Incident, User, IncidentStatus } from '../types';

const API_BASE = '/api/v1';

export class ApiService {
  // System Health
  static async getHealth() {
    const res = await fetch(`${API_BASE}/health`);
    return res.json();
  }

  static async getReady() {
    const res = await fetch(`${API_BASE}/ready`);
    return res.json();
  }

  static async getCurrentUser(): Promise<{ user: User }> {
    const res = await fetch(`${API_BASE}/auth/me`);
    return res.json();
  }

  // Clusters
  static async getClusters(): Promise<Cluster[]> {
    const res = await fetch(`${API_BASE}/clusters`);
    return res.json();
  }

  static async registerCluster(clusterName: string) {
    const res = await fetch(`${API_BASE}/clusters/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clusterName }),
    });
    return res.json();
  }

  static async connectKubeconfig(kubeconfig: string, clusterName?: string) {
    const res = await fetch(`${API_BASE}/clusters/connect-kubeconfig`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kubeconfig, clusterName }),
    });
    return res.json();
  }

  static async deleteCluster(id: string) {
    const res = await fetch(`${API_BASE}/clusters/${id}`, { method: 'DELETE' });
    return res.json();
  }

  // Sub-resources
  static async getNodes(clusterId: string): Promise<K8sNode[]> {
    const res = await fetch(`${API_BASE}/clusters/${clusterId}/nodes`);
    return res.json();
  }

  static async getNamespaces(clusterId: string): Promise<K8sNamespace[]> {
    const res = await fetch(`${API_BASE}/clusters/${clusterId}/namespaces`);
    return res.json();
  }

  static async getPods(clusterId: string): Promise<K8sPod[]> {
    const res = await fetch(`${API_BASE}/clusters/${clusterId}/pods`);
    return res.json();
  }

  static async getDeployments(clusterId: string): Promise<K8sDeployment[]> {
    const res = await fetch(`${API_BASE}/clusters/${clusterId}/deployments`);
    return res.json();
  }

  static async getServices(clusterId: string): Promise<K8sService[]> {
    const res = await fetch(`${API_BASE}/clusters/${clusterId}/services`);
    return res.json();
  }

  static async getEvents(clusterId: string): Promise<K8sEvent[]> {
    const res = await fetch(`${API_BASE}/clusters/${clusterId}/events`);
    return res.json();
  }

  // Incidents
  static async getIncidents(params?: { cluster_id?: string; status?: string; severity?: string }): Promise<Incident[]> {
    const url = new URL(`${window.location.origin}${API_BASE}/incidents`);
    if (params?.cluster_id) url.searchParams.append('cluster_id', params.cluster_id);
    if (params?.status) url.searchParams.append('status', params.status);
    if (params?.severity) url.searchParams.append('severity', params.severity);

    const res = await fetch(url.toString());
    return res.json();
  }

  static async getIncident(id: string): Promise<Incident> {
    const res = await fetch(`${API_BASE}/incidents/${id}`);
    return res.json();
  }

  static async updateIncidentStatus(id: string, status: IncidentStatus, note?: string): Promise<Incident> {
    const res = await fetch(`${API_BASE}/incidents/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, note }),
    });
    return res.json();
  }

  static async triggerAiDiagnosis(id: string) {
    const res = await fetch(`${API_BASE}/incidents/${id}/ai-diagnose`, { method: 'POST' });
    return res.json();
  }

  // Test Failure Scenario Trigger
  static async triggerTestScenario(clusterId: string, scenario: 'broken_deployment' | 'crashloop' | 'oom_kill' | 'node_not_ready' | 'clean') {
    const res = await fetch(`${API_BASE}/test/trigger-failure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cluster_id: clusterId, scenario }),
    });
    return res.json();
  }

  // SSE Stream
  static subscribeStream(onMessage: (event: string, data: any) => void) {
    const eventSource = new EventSource(`${API_BASE}/stream`);

    eventSource.onopen = () => {
      onMessage('status', { state: 'Connected' });
    };

    eventSource.onerror = () => {
      onMessage('status', { state: 'Reconnecting' });
    };

    const eventNames = ['connected', 'cluster_update', 'cluster_sync', 'incident_created', 'incident_updated', 'cluster_deleted'];
    for (const name of eventNames) {
      eventSource.addEventListener(name, (e: MessageEvent) => {
        try {
          const parsed = JSON.parse(e.data);
          onMessage(name, parsed);
        } catch (err) {
          console.error('SSE parse error:', err);
        }
      });
    }

    return () => {
      eventSource.close();
    };
  }
}
