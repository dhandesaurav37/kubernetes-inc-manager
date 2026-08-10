import unittest
from unittest.mock import MagicMock, patch
import os
import sys

# Mock missing modules if running in an environment without pip packages
try:
    import kubernetes
except ImportError:
    mock_k8s = MagicMock()
    mock_client = MagicMock()
    mock_config = MagicMock()
    mock_k8s.client = mock_client
    mock_k8s.config = mock_config
    sys.modules['kubernetes'] = mock_k8s
    sys.modules['kubernetes.client'] = mock_client
    sys.modules['kubernetes.config'] = mock_config

try:
    import requests
except ImportError:
    mock_requests = MagicMock()
    sys.modules['requests'] = mock_requests

# Add agent directory to sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../agent')))

from agent import SkyOpsAgent

class TestSkyOpsAgent(unittest.TestCase):
    def setUp(self):
        self.agent = SkyOpsAgent()
        self.agent.v1 = MagicMock()
        self.agent.apps_v1 = MagicMock()
        self.agent.version_api = MagicMock()

    def test_get_cluster_version_real_api(self):
        mock_code_version = MagicMock()
        mock_code_version.git_version = "v1.35.1"
        self.agent.version_api.get_code.return_value = mock_code_version

        version = self.agent.get_cluster_version()
        self.assertEqual(version, "v1.35.1")
        self.agent.version_api.get_code.assert_called_once()

    def test_collect_nodes_real_data(self):
        mock_node = MagicMock()
        mock_node.metadata.name = "controlplane"
        mock_node.metadata.labels = {"node-role.kubernetes.io/control-plane": ""}

        # Condition
        mock_cond = MagicMock()
        mock_cond.type = "Ready"
        mock_cond.status = "True"
        mock_cond.reason = "KubeletReady"
        mock_cond.message = "kubelet is posting ready status"
        mock_node.status.conditions = [mock_cond]

        # Address
        mock_addr = MagicMock()
        mock_addr.type = "InternalIP"
        mock_addr.address = "192.168.1.50"
        mock_node.status.addresses = [mock_addr]

        # Node Info
        mock_node.status.node_info.kubelet_version = "v1.35.1"
        mock_node.status.node_info.os_image = "Ubuntu 22.04 LTS"
        mock_node.status.node_info.container_runtime_version = "containerd://1.7.2"

        # Capacity
        mock_node.status.capacity = {"cpu": "8", "memory": "32Gi"}

        self.agent.v1.list_node.return_value.items = [mock_node]

        nodes = self.agent.collect_nodes()

        self.assertEqual(len(nodes), 1)
        node = nodes[0]
        self.assertEqual(node["name"], "controlplane")
        self.assertEqual(node["status"], "Ready")
        self.assertEqual(node["internalIP"], "192.168.1.50")
        self.assertEqual(node["kubeletVersion"], "v1.35.1")
        self.assertEqual(node["osImage"], "Ubuntu 22.04 LTS")
        self.assertEqual(node["containerRuntime"], "containerd://1.7.2")
        self.assertEqual(node["cpuCapacity"], "8")
        self.assertEqual(node["memoryCapacity"], "32Gi")

    def test_collect_nodes_missing_optional_data_uses_unknown_not_fake_defaults(self):
        mock_node = MagicMock()
        mock_node.metadata.name = "node01"
        mock_node.metadata.labels = {}
        mock_node.status.conditions = []
        mock_node.status.addresses = []
        mock_node.status.node_info = None
        mock_node.status.capacity = {}

        self.agent.v1.list_node.return_value.items = [mock_node]

        nodes = self.agent.collect_nodes()

        self.assertEqual(len(nodes), 1)
        node = nodes[0]
        self.assertEqual(node["internalIP"], "unknown")
        self.assertEqual(node["kubeletVersion"], "unknown")
        self.assertEqual(node["osImage"], "unknown")
        self.assertEqual(node["containerRuntime"], "unknown")
        self.assertEqual(node["cpuCapacity"], "unknown")
        self.assertEqual(node["memoryCapacity"], "unknown")

        # Verify no fake legacy defaults remain
        self.assertNotEqual(node["internalIP"], "10.0.0.1")
        self.assertNotEqual(node["kubeletVersion"], "v1.28.2")
        self.assertNotEqual(node["osImage"], "Linux")
        self.assertNotEqual(node["containerRuntime"], "containerd")
        self.assertNotEqual(node["cpuCapacity"], "4")
        self.assertNotEqual(node["memoryCapacity"], "16Gi")

    def test_collect_services_real_endpoint_data(self):
        # Service 1: web-service with 2 healthy endpoints
        mock_svc1 = MagicMock()
        mock_svc1.metadata.namespace = "default"
        mock_svc1.metadata.name = "web-service"
        mock_svc1.spec.type = "ClusterIP"
        mock_svc1.spec.cluster_ip = "10.96.0.10"
        mock_svc1.spec.ports = []

        # Service 2: orphan-service with 0 endpoints
        mock_svc2 = MagicMock()
        mock_svc2.metadata.namespace = "default"
        mock_svc2.metadata.name = "orphan-service"
        mock_svc2.spec.type = "ClusterIP"
        mock_svc2.spec.cluster_ip = "10.96.0.20"
        mock_svc2.spec.ports = []

        self.agent.v1.list_service_for_all_namespaces.return_value.items = [mock_svc1, mock_svc2]

        # Endpoints
        mock_ep = MagicMock()
        mock_ep.metadata.namespace = "default"
        mock_ep.metadata.name = "web-service"
        
        mock_subset = MagicMock()
        mock_subset.addresses = [MagicMock(), MagicMock()] # 2 ready endpoints
        mock_subset.not_ready_addresses = []
        mock_ep.subsets = [mock_subset]

        self.agent.v1.list_endpoints_for_all_namespaces.return_value.items = [mock_ep]

        services = self.agent.collect_services()

        self.assertEqual(len(services), 2)
        
        web_svc = next(s for s in services if s["name"] == "web-service")
        self.assertEqual(web_svc["endpointsCount"], 2)
        self.assertTrue(web_svc["hasHealthyEndpoints"])

        orphan_svc = next(s for s in services if s["name"] == "orphan-service")
        self.assertEqual(orphan_svc["endpointsCount"], 0)
        self.assertFalse(orphan_svc["hasHealthyEndpoints"])

    @patch('requests.post')
    def test_sync_sends_real_version_and_configured_env(self, mock_post):
        mock_post.return_value.status_code = 200
        mock_post.return_value.json.return_value = {"success": True}

        mock_code_version = MagicMock()
        mock_code_version.git_version = "v1.35.1"
        self.agent.version_api.get_code.return_value = mock_code_version

        self.agent.v1.list_node.return_value.items = []
        self.agent.v1.list_namespace.return_value.items = []
        self.agent.v1.list_pod_for_all_namespaces.return_value.items = []
        self.agent.apps_v1.list_deployment_for_all_namespaces.return_value.items = []
        self.agent.v1.list_endpoints_for_all_namespaces.return_value.items = []
        self.agent.v1.list_service_for_all_namespaces.return_value.items = []
        self.agent.v1.list_event_for_all_namespaces.return_value.items = []

        self.agent.server_url = "http://test-server:3000"
        self.agent.agent_token = "my-secret-token"
        
        self.agent.sync()

        mock_post.assert_called_once()
        args, kwargs = mock_post.call_args
        self.assertEqual(args[0], "http://test-server:3000/api/v1/agent/sync")
        self.assertEqual(kwargs["headers"]["Authorization"], "Bearer my-secret-token")
        
        payload = kwargs["json"]
        self.assertEqual(payload["cluster_version"], "v1.35.1")

if __name__ == '__main__':
    unittest.main()
