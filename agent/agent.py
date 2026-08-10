import os
import time
import logging
import requests
from typing import Dict, Any, List
from kubernetes import client, config

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")

class SkyOpsAgent:
    def __init__(self):
        self.load_k8s_config()
        self.v1 = client.CoreV1Api()
        self.apps_v1 = client.AppsV1Api()
        self.version_api = client.VersionApi()
        
        self.server_url = os.getenv("SKYOPS_SERVER_URL", "http://skyops-server:3000")
        self.agent_token = os.getenv("SKYOPS_AGENT_TOKEN", "skyops_token_default")
        self.cluster_id = os.getenv("CLUSTER_ID", "k8s-cluster-auto")
        self.cluster_name = os.getenv("CLUSTER_NAME", "Customer Kubernetes Cluster")
        self.sync_interval = int(os.getenv("SYNC_INTERVAL", "10"))

    def load_k8s_config(self):
        try:
            config.load_incluster_config()
            logging.info("Loaded in-cluster Kubernetes ServiceAccount configuration.")
        except Exception:
            try:
                config.load_kube_config()
                logging.info("Loaded local kubeconfig file.")
            except Exception as e:
                logging.error(f"Could not load Kubernetes configuration: {e}")

    def get_cluster_version(self) -> str:
        try:
            version_info = self.version_api.get_code()
            return version_info.git_version or "unknown"
        except Exception as e:
            logging.error(f"Error fetching cluster version from Kubernetes API: {e}")
            return "unknown"

    def collect_nodes(self) -> List[Dict[str, Any]]:
        try:
            nodes = self.v1.list_node()
            result = []
            for n in nodes.items:
                conditions = []
                for c in n.status.conditions or []:
                    conditions.append({
                        "type": c.type,
                        "status": c.status,
                        "reason": c.reason or "",
                        "message": c.message or ""
                    })
                
                is_ready = any(c.type == "Ready" and c.status == "True" for c in (n.status.conditions or []))
                internal_ip = None
                external_ip = None
                for addr in (n.status.addresses or []):
                    if addr.type == "InternalIP":
                        internal_ip = addr.address
                    elif addr.type == "ExternalIP":
                        external_ip = addr.address

                roles = [
                    k.replace("node-role.kubernetes.io/", "") 
                    for k in (n.metadata.labels or {}).keys() 
                    if k.startswith("node-role.kubernetes.io/")
                ]

                node_info = n.status.node_info if n.status else None
                kubelet_version = getattr(node_info, 'kubelet_version', None) if node_info else None
                os_image = getattr(node_info, 'os_image', None) if node_info else None
                container_runtime = getattr(node_info, 'container_runtime_version', None) if node_info else None

                capacity = n.status.capacity if (n.status and n.status.capacity) else {}
                cpu_capacity = str(capacity["cpu"]) if "cpu" in capacity else None
                memory_capacity = str(capacity["memory"]) if "memory" in capacity else None

                result.append({
                    "name": n.metadata.name,
                    "status": "Ready" if is_ready else "NotReady",
                    "roles": roles,
                    "internalIP": internal_ip if internal_ip else "unknown",
                    "externalIP": external_ip,
                    "kubeletVersion": kubelet_version if kubelet_version else "unknown",
                    "osImage": os_image if os_image else "unknown",
                    "containerRuntime": container_runtime if container_runtime else "unknown",
                    "cpuCapacity": cpu_capacity if cpu_capacity else "unknown",
                    "memoryCapacity": memory_capacity if memory_capacity else "unknown",
                    "conditions": conditions,
                    "podsCount": 0
                })
            return result
        except Exception as e:
            logging.error(f"Error collecting nodes: {e}")
            return []

    def collect_namespaces(self) -> List[Dict[str, Any]]:
        try:
            namespaces = self.v1.list_namespace()
            return [{
                "name": ns.metadata.name,
                "status": ns.status.phase or "Active",
                "creationTimestamp": ns.metadata.creation_timestamp.isoformat() if ns.metadata.creation_timestamp else None
            } for ns in namespaces.items]
        except Exception as e:
            logging.error(f"Error collecting namespaces: {e}")
            return []

    def collect_pods(self) -> List[Dict[str, Any]]:
        try:
            pods = self.v1.list_pod_for_all_namespaces()
            result = []
            for p in pods.items:
                c_statuses = []
                for cs in (p.status.container_statuses or []):
                    state = "running"
                    state_reason = ""
                    state_msg = ""
                    if cs.state.waiting:
                        state = "waiting"
                        state_reason = cs.state.waiting.reason or ""
                        state_msg = cs.state.waiting.message or ""
                    elif cs.state.terminated:
                        state = "terminated"
                        state_reason = cs.state.terminated.reason or ""
                        state_msg = cs.state.terminated.message or ""

                    c_statuses.append({
                        "name": cs.name,
                        "ready": cs.ready,
                        "restartCount": cs.restart_count,
                        "image": cs.image,
                        "state": state,
                        "stateReason": state_reason,
                        "stateMessage": state_msg
                    })

                total_containers = len(p.spec.containers) if (p.spec and p.spec.containers) else 1
                ready_containers = sum(1 for cs in c_statuses if cs["ready"])
                restarts = sum(cs["restartCount"] for cs in c_statuses)

                result.append({
                    "namespace": p.metadata.namespace,
                    "name": p.metadata.name,
                    "uid": p.metadata.uid or f"{p.metadata.namespace}-{p.metadata.name}",
                    "phase": p.status.phase or "Unknown",
                    "nodeName": p.spec.node_name if p.spec else None,
                    "podIP": p.status.pod_ip if p.status else None,
                    "restartCount": restarts,
                    "readyContainers": ready_containers,
                    "totalContainers": total_containers,
                    "images": [c.image for c in p.spec.containers] if (p.spec and p.spec.containers) else [],
                    "creationTimestamp": p.metadata.creation_timestamp.isoformat() if (p.metadata and p.metadata.creation_timestamp) else "",
                    "containerStatuses": c_statuses,
                    "reason": p.status.reason or "" if p.status else "",
                    "message": p.status.message or "" if p.status else ""
                })
            return result
        except Exception as e:
            logging.error(f"Error collecting pods: {e}")
            return []

    def collect_deployments(self) -> List[Dict[str, Any]]:
        try:
            deps = self.apps_v1.list_deployment_for_all_namespaces()
            result = []
            for d in deps.items:
                images = [c.image for c in d.spec.template.spec.containers] if (d.spec and d.spec.template and d.spec.template.spec) else []
                result.append({
                    "namespace": d.metadata.namespace,
                    "name": d.metadata.name,
                    "uid": d.metadata.uid or f"{d.metadata.namespace}-{d.metadata.name}",
                    "desiredReplicas": d.spec.replicas if (d.spec and d.spec.replicas is not None) else 1,
                    "readyReplicas": d.status.ready_replicas or 0 if d.status else 0,
                    "availableReplicas": d.status.available_replicas or 0 if d.status else 0,
                    "updatedReplicas": d.status.updated_replicas or 0 if d.status else 0,
                    "images": images,
                    "creationTimestamp": d.metadata.creation_timestamp.isoformat() if (d.metadata and d.metadata.creation_timestamp) else ""
                })
            return result
        except Exception as e:
            logging.error(f"Error collecting deployments: {e}")
            return []

    def collect_services(self) -> List[Dict[str, Any]]:
        try:
            endpoints_map = {}
            try:
                ep_list = self.v1.list_endpoints_for_all_namespaces()
                for ep in ep_list.items:
                    key = (ep.metadata.namespace, ep.metadata.name)
                    ready_count = 0
                    not_ready_count = 0
                    for subset in (ep.subsets or []):
                        ready_count += len(subset.addresses or [])
                        not_ready_count += len(subset.not_ready_addresses or [])
                    endpoints_map[key] = {
                        "endpointsCount": ready_count + not_ready_count,
                        "hasHealthyEndpoints": ready_count > 0
                    }
            except Exception as ep_err:
                logging.error(f"Error fetching endpoints: {ep_err}")

            svcs = self.v1.list_service_for_all_namespaces()
            result = []
            for s in svcs.items:
                ports = []
                for pt in (s.spec.ports or []):
                    ports.append({
                        "port": pt.port,
                        "targetPort": str(pt.target_port),
                        "protocol": pt.protocol or "TCP"
                    })

                key = (s.metadata.namespace, s.metadata.name)
                ep_info = endpoints_map.get(key, {"endpointsCount": 0, "hasHealthyEndpoints": False})

                result.append({
                    "namespace": s.metadata.namespace,
                    "name": s.metadata.name,
                    "uid": s.metadata.uid or f"{s.metadata.namespace}-{s.metadata.name}",
                    "type": s.spec.type or "ClusterIP",
                    "clusterIP": s.spec.cluster_ip or "None",
                    "ports": ports,
                    "endpointsCount": ep_info["endpointsCount"],
                    "hasHealthyEndpoints": ep_info["hasHealthyEndpoints"]
                })
            return result
        except Exception as e:
            logging.error(f"Error collecting services: {e}")
            return []

    def collect_events(self) -> List[Dict[str, Any]]:
        try:
            events = self.v1.list_event_for_all_namespaces()
            result = []
            for e in events.items:
                result.append({
                    "uid": e.metadata.uid or f"{e.metadata.namespace}-{e.metadata.name}",
                    "namespace": e.metadata.namespace,
                    "name": e.metadata.name,
                    "reason": e.reason or "Normal",
                    "message": e.message or "",
                    "type": e.type or "Normal",
                    "count": e.count or 1,
                    "firstTimestamp": e.first_timestamp.isoformat() if e.first_timestamp else "",
                    "lastTimestamp": e.last_timestamp.isoformat() if e.last_timestamp else "",
                    "involvedObject": {
                        "kind": e.involved_object.kind or "Pod" if e.involved_object else "Pod",
                        "name": e.involved_object.name or "" if e.involved_object else "",
                        "namespace": e.involved_object.namespace or "default" if e.involved_object else "default",
                        "uid": e.involved_object.uid if e.involved_object else None
                    }
                })
            return result
        except Exception as e:
            logging.error(f"Error collecting events: {e}")
            return []

    def sync(self):
        logging.info("SkyOps Agent running discovery and metrics harvest...")
        cluster_version = self.get_cluster_version()
        payload = {
            "cluster_id": self.cluster_id,
            "cluster_name": self.cluster_name,
            "cluster_version": cluster_version,
            "agent_version": "v1.0.2",
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "nodes": self.collect_nodes(),
            "namespaces": self.collect_namespaces(),
            "pods": self.collect_pods(),
            "deployments": self.collect_deployments(),
            "services": self.collect_services(),
            "events": self.collect_events()
        }

        url = f"{self.server_url.rstrip('/')}/api/v1/agent/sync"
        headers = {
            "Authorization": f"Bearer {self.agent_token}",
            "Content-Type": "application/json"
        }

        try:
            resp = requests.post(url, json=payload, headers=headers, timeout=10)
            if resp.status_code == 200:
                logging.info(f"Sync successful: {resp.json()}")
            else:
                logging.warning(f"Sync returned HTTP {resp.status_code}: {resp.text}")
        except Exception as err:
            logging.error(f"Failed to post metrics to SkyOps Server at {url}: {err}")

    def run(self):
        logging.info(f"SkyOps Agent started. Server URL={self.server_url}, Sync Interval={self.sync_interval}s")
        while True:
            self.sync()
            time.sleep(self.sync_interval)

if __name__ == "__main__":
    agent = SkyOpsAgent()
    agent.run()
