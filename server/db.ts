import {
  Cluster,
  K8sNode,
  K8sNamespace,
  K8sPod,
  K8sDeployment,
  K8sService,
  K8sEvent,
  Incident,
  User,
  SyncPayload,
  IncidentStatus,
} from '../src/types';

// In-memory + persistent store for SkyOps
class SkyOpsDatabase {
  private clusters: Map<string, Cluster> = new Map();
  private nodes: Map<string, K8sNode[]> = new Map(); // cluster_id -> nodes
  private namespaces: Map<string, K8sNamespace[]> = new Map(); // cluster_id -> namespaces
  private pods: Map<string, K8sPod[]> = new Map(); // cluster_id -> pods
  private deployments: Map<string, K8sDeployment[]> = new Map(); // cluster_id -> deployments
  private services: Map<string, K8sService[]> = new Map(); // cluster_id -> services
  private events: Map<string, K8sEvent[]> = new Map(); // cluster_id -> events
  private incidents: Map<string, Incident> = new Map(); // incident_id -> incident
  private agentTokens: Map<string, { token: string; clusterName: string; createdAt: string }> = new Map();

  private users: User[] = [
    {
      id: 'usr-admin-1',
      email: 'admin@skyops.internal',
      name: 'System Admin',
      role: 'ADMIN',
    },
    {
      id: 'usr-op-1',
      email: 'operator@skyops.internal',
      name: 'Site Reliability Engineer',
      role: 'OPERATOR',
    },
    {
      id: 'usr-viewer-1',
      email: 'viewer@skyops.internal',
      name: 'Read Only Viewer',
      role: 'VIEWER',
    },
  ];

  constructor() {
    // Generate default cluster registration token
    const defaultToken = 'skyops_token_live_cluster_prod';
    this.agentTokens.set(defaultToken, {
      token: defaultToken,
      clusterName: 'Primary Cluster',
      createdAt: new Date().toISOString(),
    });
  }

  // --- Cluster Operations ---
  public getClusters(): Cluster[] {
    return Array.from(this.clusters.values());
  }

  public getCluster(id: string): Cluster | undefined {
    return this.clusters.get(id);
  }

  public setCluster(cluster: Cluster): void {
    this.clusters.set(cluster.id, cluster);
  }

  public deleteCluster(id: string): boolean {
    this.nodes.delete(id);
    this.namespaces.delete(id);
    this.pods.delete(id);
    this.deployments.delete(id);
    this.services.delete(id);
    this.events.delete(id);
    return this.clusters.delete(id);
  }

  // --- Agent Tokens ---
  public createAgentToken(clusterName: string): string {
    const token = `skyops_token_${Math.random().toString(36).substring(2, 11)}_${Date.now()}`;
    this.agentTokens.set(token, {
      token,
      clusterName,
      createdAt: new Date().toISOString(),
    });
    return token;
  }

  public validateAgentToken(token: string): boolean {
    return this.agentTokens.has(token);
  }

  public getAgentTokens() {
    return Array.from(this.agentTokens.values());
  }

  // --- Sync Data ---
  public syncClusterData(payload: SyncPayload): { cluster: Cluster; isNew: boolean } {
    const clusterId = payload.cluster_id;
    let isNew = false;
    let cluster = this.clusters.get(clusterId);

    if (!cluster) {
      isNew = true;
      cluster = {
        id: clusterId,
        name: payload.cluster_name || `cluster-${clusterId.slice(0, 8)}`,
        version: payload.cluster_version || 'v1.28.2',
        nodeCount: payload.nodes?.length || 0,
        podCount: payload.pods?.length || 0,
        namespaceCount: payload.namespaces?.length || 0,
        status: 'online',
        lastHeartbeat: payload.timestamp || new Date().toISOString(),
        agentVersion: payload.agent_version || 'v1.0.0',
        agentToken: 'token_verified',
      };
    } else {
      cluster.nodeCount = payload.nodes?.length ?? cluster.nodeCount;
      cluster.podCount = payload.pods?.length ?? cluster.podCount;
      cluster.namespaceCount = payload.namespaces?.length ?? cluster.namespaceCount;
      cluster.lastHeartbeat = payload.timestamp || new Date().toISOString();
      cluster.status = 'online';
      if (payload.cluster_version) cluster.version = payload.cluster_version;
      if (payload.agent_version) cluster.agentVersion = payload.agent_version;
    }

    this.clusters.set(clusterId, cluster);

    if (payload.nodes) this.nodes.set(clusterId, payload.nodes);
    if (payload.namespaces) this.namespaces.set(clusterId, payload.namespaces);
    if (payload.pods) this.pods.set(clusterId, payload.pods);
    if (payload.deployments) this.deployments.set(clusterId, payload.deployments);
    if (payload.services) this.services.set(clusterId, payload.services);

    if (payload.events) {
      const existingEvents = this.events.get(clusterId) || [];
      // Deduplicate events by uid or combination
      const combined = [...payload.events, ...existingEvents];
      const seen = new Set<string>();
      const deduped: K8sEvent[] = [];
      for (const ev of combined) {
        const key = ev.uid || `${ev.namespace}-${ev.name}-${ev.reason}-${ev.lastTimestamp}`;
        if (!seen.has(key)) {
          seen.add(key);
          deduped.push(ev);
        }
      }
      this.events.set(clusterId, deduped.slice(0, 100)); // Keep recent 100 events
    }

    return { cluster, isNew };
  }

  // --- Getters for Cluster Resources ---
  public getNodes(clusterId: string): K8sNode[] {
    return this.nodes.get(clusterId) || [];
  }

  public getNamespaces(clusterId: string): K8sNamespace[] {
    return this.namespaces.get(clusterId) || [];
  }

  public getPods(clusterId: string): K8sPod[] {
    return this.pods.get(clusterId) || [];
  }

  public getDeployments(clusterId: string): K8sDeployment[] {
    return this.deployments.get(clusterId) || [];
  }

  public getServices(clusterId: string): K8sService[] {
    return this.services.get(clusterId) || [];
  }

  public getEvents(clusterId: string): K8sEvent[] {
    return this.events.get(clusterId) || [];
  }

  // --- Incidents ---
  public getIncidents(filter?: { cluster_id?: string; status?: string; severity?: string }): Incident[] {
    let list = Array.from(this.incidents.values());
    if (filter?.cluster_id) {
      list = list.filter((i) => i.cluster_id === filter.cluster_id);
    }
    if (filter?.status) {
      list = list.filter((i) => i.status === filter.status);
    }
    if (filter?.severity) {
      list = list.filter((i) => i.severity === filter.severity);
    }
    return list.sort((a, b) => new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime());
  }

  public getIncident(id: string): Incident | undefined {
    return this.incidents.get(id);
  }

  public saveIncident(incident: Incident): void {
    this.incidents.set(incident.incident_id, incident);
  }

  public updateIncidentStatus(id: string, status: IncidentStatus, note?: string): Incident | undefined {
    const inc = this.incidents.get(id);
    if (!inc) return undefined;
    inc.status = status;
    inc.updated_at = new Date().toISOString();
    inc.state_history.push({
      timestamp: inc.updated_at,
      status,
      state: inc.current_state,
      note: note || `Status updated to ${status}`,
    });
    this.incidents.set(id, inc);
    return inc;
  }

  // --- Users ---
  public getUsers(): User[] {
    return this.users;
  }
}

export const db = new SkyOpsDatabase();
