"""SuperAI 代码解构师后端桥接层测试套件。"""

from __future__ import annotations

import sys
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from server import app  # noqa: E402

client = TestClient(app)


SAMPLE_MULTILANG_FILES = [
    {
        "path": "backend/main.py",
        "content": (
            "from services.order import OrderService\n"
            "from utils.pricing import calculate_total\n\n"
            "MAX_ITEMS = 50\n\n"
            "def bootstrap_app(env_mode: str):\n"
            "    svc = OrderService()\n"
            "    if env_mode == 'prod' and MAX_ITEMS > 0:\n"
            "        return calculate_total(svc.list_prices())\n"
            "    return 0\n"
        ),
    },
    {
        "path": "backend/services/order.py",
        "content": (
            "from utils.pricing import calculate_total\n\n"
            "class OrderService:\n"
            "    def list_prices(self):\n"
            "        return [100, 200]\n\n"
            "    def checkout(self, items, coupon=None):\n"
            "        if not items:\n"
            "            return 0\n"
            "        total = calculate_total(items)\n"
            "        if coupon:\n"
            "            return max(0, total - 20)\n"
            "        return total\n"
        ),
    },
    {
        "path": "backend/utils/pricing.py",
        "content": (
            "TAX_RATE = 0.08\n\n"
            "def calculate_total(prices):\n"
            "    total = 0\n"
            "    for p in prices:\n"
            "        if p > 0:\n"
            "            total += p\n"
            "    return round(total * (1 + TAX_RATE), 2)\n"
        ),
    },
    {
        "path": "web/src/App.tsx",
        "content": (
            "import { OrderCard } from './components/OrderCard';\n"
            "import { formatPrice } from './utils/format';\n\n"
            "export function App() {\n"
            "  const label = formatPrice(320);\n"
            "  return label ? OrderCard(label) : null;\n"
            "}\n"
        ),
    },
    {
        "path": "web/src/components/OrderCard.tsx",
        "content": (
            "import { formatPrice } from '../utils/format';\n\n"
            "export interface OrderProps {\n"
            "  amount: number;\n"
            "}\n\n"
            "export const OrderCard = (title: string) => {\n"
            "  return title || formatPrice(0);\n"
            "};\n"
        ),
    },
    {
        "path": "web/src/utils/format.ts",
        "content": (
            "export function formatPrice(value: number): string {\n"
            "  return value >= 0 ? `¥${value.toFixed(2)}` : '¥0.00';\n"
            "}\n"
        ),
    },
    {
        "path": "gateway/main.go",
        "content": (
            "package main\n\n"
            "import (\n"
            '  "fmt"\n'
            '  "demo/router"\n'
            ")\n\n"
            "func main() {\n"
            "  fmt.Println(router.Start())\n"
            "}\n"
        ),
    },
    {
        "path": "gateway/router/router.go",
        "content": (
            "package router\n\n"
            "type RouteTable struct {\n"
            "  Count int\n"
            "}\n\n"
            "func Start() string {\n"
            "  return \"ready\"\n"
            "}\n"
        ),
    },
]


def test_health_endpoint() -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["mode"] == "offline_static"
    assert body["presets_count"] >= 2


def test_presets_crud() -> None:
    initial = client.get("/api/presets")
    assert initial.status_code == 200
    assert len(initial.json()["presets"]) >= 2

    created = client.post(
        "/api/presets",
        json={
            "name": "仅核心业务代码",
            "description": "排除构建目录与测试文件",
            "wiki_depth": "overview",
            "exclude_patterns": ["dist", "tests"],
            "include_mermaid": True,
        },
    )
    assert created.status_code == 201
    preset_id = created.json()["id"]
    assert created.json()["name"] == "仅核心业务代码"

    deleted = client.delete(f"/api/presets/{preset_id}")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True

    missing = client.delete("/api/presets/nonexistent-id")
    assert missing.status_code == 404


def test_repo_analyze_multilang_dependencies_and_wiki() -> None:
    resp = client.post(
        "/api/repo/analyze",
        json={
            "project_name": "星云电商核心引擎",
            "files": SAMPLE_MULTILANG_FILES,
            "wiki_depth": "comprehensive",
        },
    )
    assert resp.status_code == 200
    data = resp.json()

    assert data["summary"]["file_count"] == 8
    assert data["summary"]["edge_count"] >= 6
    assert data["summary"]["symbol_count"] >= 10

    edge_pairs = {(e["source"], e["target"]) for e in data["edges"]}
    assert ("backend/main.py", "backend/services/order.py") in edge_pairs
    assert ("backend/services/order.py", "backend/utils/pricing.py") in edge_pairs
    assert ("web/src/App.tsx", "web/src/components/OrderCard.tsx") in edge_pairs
    assert ("web/src/components/OrderCard.tsx", "web/src/utils/format.ts") in edge_pairs
    assert ("gateway/main.go", "gateway/router/router.go") in edge_pairs

    symbol_names = {s["name"] for s in data["symbols"]}
    assert "OrderService" in symbol_names
    assert "bootstrap_app" in symbol_names
    assert "calculate_total" in symbol_names
    assert "OrderProps" in symbol_names
    assert "RouteTable" in symbol_names

    wiki = data["wiki_markdown"]
    assert "# 星云电商核心引擎 — 架构全景文档" in wiki
    assert "## 1. 系统架构总览" in wiki
    assert "## 2. 核心模块手册" in wiki
    assert "## 3. 关键数据流与调用链" in wiki
    assert "## 4. 新人入职 30 分钟上手指南" in wiki
    assert "flowchart LR" in data["mermaid_diagram"]


def test_repo_analyze_rejects_empty_files() -> None:
    resp = client.post(
        "/api/repo/analyze",
        json={"project_name": "空项目", "files": []},
    )
    assert resp.status_code == 400


def test_jobs_and_batch_endpoints() -> None:
    job_resp = client.post(
        "/api/jobs",
        json={
            "project_name": "订单微服务",
            "files": SAMPLE_MULTILANG_FILES[:3],
        },
    )
    assert job_resp.status_code == 201
    job_id = job_resp.json()["id"]
    assert job_resp.json()["status"] == "completed"

    fetch_resp = client.get(f"/api/jobs/{job_id}")
    assert fetch_resp.status_code == 200
    assert fetch_resp.json()["result"]["summary"]["file_count"] == 3

    cancel_resp = client.post(f"/api/jobs/{job_id}/cancel")
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "cancelled"

    batch_resp = client.post(
        "/api/batch",
        json={
            "items": [
                {"project_name": "子仓A", "files": SAMPLE_MULTILANG_FILES[:2]},
                {"project_name": "子仓B", "files": SAMPLE_MULTILANG_FILES[3:6]},
            ]
        },
    )
    assert batch_resp.status_code == 201
    assert batch_resp.json()["count"] == 2

    empty_batch = client.post("/api/batch", json={"items": []})
    assert empty_batch.status_code == 400
