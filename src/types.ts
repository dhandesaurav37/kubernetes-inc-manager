export type ClusterStatus = 'online' | 'degraded' | 'offline';

export interface Cluster {
  id: string;
  name: string;
  version: string;
  nodeCount: number;
  podCount: number;
  namespaceCount: number;
  status: ClusterStatus;
  lastHeartbeat: string;
  agentVersion: string;
  agentToken: string;
  provider?: string;
  apiEndpoint?: string;
  outboxPendingCount?: number;
}

export interface NodeCondition {
  type: string; // Ready, MemoryPressure, DiskPressure, PIDPressure
  status: 'True' | 'False' | 'Unknown';
  reason?: string;
  message?: string;
  lastTransitionTime?: string;
}

export interface K8sNode {
  name: string;
  status: 'Ready' | 'NotReady' | 'Unknown';
  roles: string[];
  internalIP: string;
  externalIP?: string;
  kubeletVersion: string;
  osImage: string;
  containerRuntime: string;
  cpuCapacity: string;
  memoryCapacity: string;
  cpuAllocatable?: string;
  memoryAllocatable?: string;
  conditions: NodeCondition[];
  podsCount: number;
}

export interface K8sNamespace {
  name: string;
  status: string;
  creationTimestamp?: string;
}

export interface ContainerStatus {
  name: string;
  ready: boolean;
  restartCount: number;
  image: string;
  state: 'running' | 'waiting' | 'terminated';
  stateReason?: string;
  stateMessage?: string;
}

export interface K8sPod {
  namespace: string;
  name: string;
  uid: string;
  phase: 'Running' | 'Pending' | 'Succeeded' | 'Failed' | 'Unknown';
  nodeName?: string;
  podIP?: string;
  restartCount: number;
  readyContainers: number;
  totalContainers: number;
  images: string[];
  creationTimestamp: string;
  containerStatuses: ContainerStatus[];
  reason?: string;
  message?: string;
  labels?: Record<string, string>;
  ownerKind?: string;
  ownerName?: string;
}

export interface K8sDeployment {
  namespace: string;
  name: string;
  uid: string;
  desiredReplicas: number;
  readyReplicas: number;
  availableReplicas: number;
  updatedReplicas: number;
  images: string[];
  creationTimestamp: string;
  conditions?: { type: string; status: string; reason?: string; message?: string }[];
}

export interface ServicePort {
  port: number;
  targetPort: number | string;
  protocol: string;
}

export interface K8sService {
  namespace: string;
  name: string;
  uid: string;
  type: string;
  clusterIP: string;
  ports: ServicePort[];
  selector?: Record<string, string>;
  endpointsCount: number;
  hasHealthyEndpoints: boolean;
}

export interface InvolvedObject {
  kind: string;
  name: string;
  namespace: string;
  uid?: string;
}

export interface K8sEvent {
  uid: string;
  namespace: string;
  name: string;
  reason: string;
  message: string;
  type: 'Normal' | 'Warning';
  count: number;
  firstTimestamp: string;
  lastTimestamp: string;
  involvedObject: InvolvedObject;
}

export type IncidentSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type IncidentStatus = 'OPEN' | 'INVESTIGATING' | 'ACKNOWLEDGED' | 'RESOLVED';

export type IncidentCategory =
  | 'CrashLoopBackOff'
  | 'ImagePullBackOff'
  | 'ErrImagePull'
  | 'OOMKilled'
  | 'PodPending'
  | 'PodFailed'
  | 'ContainerRestarts'
  | 'DeploymentUnavailable'
  | 'DeploymentRollout'
  | 'ReplicaMismatch'
  | 'NodeNotReady'
  | 'NodePressure'
  | 'ServiceEndpointMissing'
  | 'FailedK8sEvent'
  | 'Custom';

export interface StateHistoryItem {
  timestamp: string;
  status: IncidentStatus;
  state: string;
  note?: string;
}

export interface RelatedResource {
  kind: string;
  name: string;
  namespace: string;
  status: string;
}

export interface AIAnalysis {
  summary: string;
  rootCause: string;
  stepByStepFix: string[];
  confidence: number;
}

export interface Incident {
  incident_id: string;
  cluster_id: string;
  status: IncidentStatus;
  severity: IncidentSeverity;
  category: IncidentCategory;
  title: string;
  resource_kind: string;
  namespace: string;
  resource_name: string;
  resource_uid?: string;
  detected_at: string;
  updated_at: string;
  current_state: string;
  occurrences: number;
  state_history: StateHistoryItem[];
  diagnosis: string;
  recovery_recommendation: string;
  related_events: K8sEvent[];
  related_resources?: RelatedResource[];
  logs?: string;
  resource_config?: string;
  ai_analysis?: AIAnalysis;
}

export type UserRole = 'ADMIN' | 'OPERATOR' | 'VIEWER';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface SyncPayload {
  cluster_id: string;
  cluster_name?: string;
  cluster_version?: string;
  agent_version?: string;
  timestamp: string;
  nodes: K8sNode[];
  namespaces: K8sNamespace[];
  pods: K8sPod[];
  deployments: K8sDeployment[];
  services: K8sService[];
  events: K8sEvent[];
}
