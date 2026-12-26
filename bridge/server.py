"""SuperAI 代码解构师 — 离线静态代码分析与本地服务桥接模块。

仅依赖 FastAPI、Pydantic 与 Python 标准库（ast / re / pathlib），
完全离线静态解析提交的源码文本，不执行外部命令，不访问外网。
"""

from __future__ import annotations

import ast
import re
import uuid
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


class SourceFileInput(BaseModel):
    path: str = Field(..., min_length=1, description="项目内相对路径")
    content: str = Field(default="", description="文件源代码文本")


class AnalyzeRepoRequest(BaseModel):
    project_name: str = Field(default="未命名代码项目", min_length=1)
    files: list[SourceFileInput] = Field(default_factory=list)
    wiki_depth: str = Field(default="comprehensive")
    exclude_patterns: list[str] = Field(
        default_factory=lambda: ["node_modules", "dist", "build", "coverage"]
    )


class PresetCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = Field(default="", max_length=240)
    wiki_depth: str = Field(default="comprehensive")
    exclude_patterns: list[str] = Field(default_factory=list)
    include_mermaid: bool = Field(default=True)


class JobCreateRequest(BaseModel):
    project_name: str = Field(default="未命名代码项目", min_length=1)
    files: list[SourceFileInput] = Field(default_factory=list)
    wiki_depth: str = Field(default="comprehensive")
    exclude_patterns: list[str] = Field(default_factory=list)


class BatchCreateRequest(BaseModel):
    items: list[JobCreateRequest] = Field(default_factory=list)


EXT_TO_LANG: dict[str, str] = {
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".py": "Python",
    ".go": "Go",
    ".json": "JSON",
    ".css": "CSS",
    ".scss": "CSS",
    ".html": "HTML",
    ".md": "Markdown",
    ".sql": "SQL",
    ".yaml": "YAML",
    ".yml": "YAML",
}

ENTRY_BASENAMES = {
    "main.ts",
    "main.tsx",
    "index.ts",
    "index.tsx",
    "app.ts",
    "app.tsx",
    "main.js",
    "index.js",
    "server.ts",
    "server.js",
    "main.py",
    "app.py",
    "server.py",
    "cli.py",
    "main.go",
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_path(raw_path: str) -> str:
    cleaned = raw_path.replace("\\", "/").strip()
    while cleaned.startswith("./"):
        cleaned = cleaned[2:]
    cleaned = cleaned.lstrip("/")
    return cleaned or "unnamed.txt"


def _detect_language(path: str) -> str:
    suffix = PurePosixPath(path).suffix.lower()
    return EXT_TO_LANG.get(suffix, "其他")


def _is_excluded(path: str, patterns: list[str]) -> bool:
    if not patterns:
        return False
    parts = path.split("/")
    for pattern in patterns:
        token = pattern.strip().replace("\\", "/").strip("/")
        if not token:
            continue
        if token in parts or path.startswith(f"{token}/"):
            return True
        if token.startswith("*.") and path.endswith(token[1:]):
            return True
    return False


def _strip_c_style_comments(code: str) -> str:
    no_block = re.sub(r"/\*[\s\S]*?\*/", "", code)
    no_line = re.sub(r"//.*", "", no_block)
    return no_line


def _estimate_regex_complexity(code: str, language: str) -> int:
    cleaned = _strip_c_style_comments(code)
    cleaned = re.sub(r"(['\"`])(?:\\.|(?!\1).)*\1", "''", cleaned)
    if language == "Go":
        tokens = re.findall(
            r"\b(?:if|for|case|select)\b|&&|\|\|",
            cleaned,
        )
    elif language == "Python":
        tokens = re.findall(
            r"\b(?:if|elif|for|while|except|and|or|case)\b",
            cleaned,
        )
    else:
        tokens = re.findall(
            r"\b(?:if|for|while|case|catch)\b|&&|\|\||\?(?!\.|:)",
            cleaned,
        )
    return 1 + len(tokens)


def _parse_python_file(path: str, content: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]], int]:
    symbols: list[dict[str, Any]] = []
    imports: list[dict[str, Any]] = []

    try:
        tree = ast.parse(content, filename=path)
    except SyntaxError:
        return _parse_python_regex(path, content)

    complexity = 1
    for node in ast.walk(tree):
        if isinstance(
            node,
            (
                ast.If,
                ast.For,
                ast.AsyncFor,
                ast.While,
                ast.ExceptHandler,
                ast.IfExp,
            ),
        ):
            complexity += 1
        elif isinstance(node, ast.BoolOp):
            complexity += max(0, len(node.values) - 1)
        elif isinstance(node, ast.comprehension):
            complexity += len(node.ifs)

    for node in tree.body:
        if isinstance(node, ast.ClassDef):
            methods = [
                child.name
                for child in node.body
                if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef))
                and not child.name.startswith("__")
            ]
            symbols.append(
                {
                    "name": node.name,
                    "kind": "class",
                    "line": node.lineno,
                    "exported": not node.name.startswith("_"),
                    "detail": f"包含 {len(methods)} 个方法" if methods else "类定义",
                    "file": path,
                }
            )
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            arg_names = [arg.arg for arg in node.args.args if arg.arg != "self"]
            prefix = "async " if isinstance(node, ast.AsyncFunctionDef) else ""
            symbols.append(
                {
                    "name": node.name,
                    "kind": "function",
                    "line": node.lineno,
                    "exported": not node.name.startswith("_"),
                    "detail": f"{prefix}def {node.name}({', '.join(arg_names[:4])})",
                    "file": path,
                }
            )
        elif isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id.isupper() and len(target.id) >= 2:
                    symbols.append(
                        {
                            "name": target.id,
                            "kind": "const",
                            "line": node.lineno,
                            "exported": True,
                            "detail": "模块常量",
                            "file": path,
                        }
                    )

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                imports.append(
                    {
                        "raw": alias.name,
                        "level": 0,
                        "line": getattr(node, "lineno", 1),
                    }
                )
        elif isinstance(node, ast.ImportFrom):
            mod = node.module or ""
            raw = ("." * node.level) + mod
            if not raw and node.names:
                raw = "." + node.names[0].name
            imports.append(
                {
                    "raw": raw,
                    "level": node.level,
                    "line": getattr(node, "lineno", 1),
                }
            )

    return symbols, imports, complexity


def _parse_python_regex(path: str, content: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]], int]:
    symbols: list[dict[str, Any]] = []
    imports: list[dict[str, Any]] = []
    lines = content.splitlines()
    for idx, line in enumerate(lines, start=1):
        cls_m = re.match(r"^\s*class\s+([A-Za-z_]\w*)", line)
        if cls_m:
            name = cls_m.group(1)
            symbols.append(
                {
                    "name": name,
                    "kind": "class",
                    "line": idx,
                    "exported": not name.startswith("_"),
                    "detail": "类定义",
                    "file": path,
                }
            )
        fn_m = re.match(r"^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)", line)
        if fn_m:
            name = fn_m.group(1)
            symbols.append(
                {
                    "name": name,
                    "kind": "function",
                    "line": idx,
                    "exported": not name.startswith("_"),
                    "detail": f"def {name}({fn_m.group(2).strip()[:36]})",
                    "file": path,
                }
            )
        imp_from = re.match(r"^\s*from\s+(\.*[\w.]*)\s+import\s+", line)
        if imp_from:
            raw = imp_from.group(1)
            level = len(raw) - len(raw.lstrip("."))
            imports.append({"raw": raw, "level": level, "line": idx})
            continue
        imp_plain = re.match(r"^\s*import\s+([\w.,\s]+)", line)
        if imp_plain:
            for item in imp_plain.group(1).split(","):
                mod = item.strip().split(" as ")[0].strip()
                if mod:
                    imports.append({"raw": mod, "level": 0, "line": idx})
    return symbols, imports, _estimate_regex_complexity(content, "Python")


def _parse_ts_js_file(path: str, content: str, language: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]], int]:
    symbols: list[dict[str, Any]] = []
    imports: list[dict[str, Any]] = []
    lines = content.splitlines()

    import_re = re.compile(
        r"""(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)"""
    )
    for idx, line in enumerate(lines, start=1):
        for m in import_re.finditer(line):
            raw = m.group(1) or m.group(2)
            if raw:
                imports.append({"raw": raw, "level": 0, "line": idx})

        cls_m = re.match(r"^\s*(export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)", line)
        if cls_m:
            symbols.append(
                {
                    "name": cls_m.group(2),
                    "kind": "class",
                    "line": idx,
                    "exported": bool(cls_m.group(1)),
                    "detail": "类定义",
                    "file": path,
                }
            )
            continue

        iface_m = re.match(r"^\s*(export\s+)?interface\s+([A-Za-z_$][\w$]*)", line)
        if iface_m:
            symbols.append(
                {
                    "name": iface_m.group(2),
                    "kind": "interface",
                    "line": idx,
                    "exported": bool(iface_m.group(1)),
                    "detail": "接口契约",
                    "file": path,
                }
            )
            continue

        type_m = re.match(r"^\s*(export\s+)?type\s+([A-Za-z_$][\w$]*)\s*=", line)
        if type_m:
            symbols.append(
                {
                    "name": type_m.group(2),
                    "kind": "type",
                    "line": idx,
                    "exported": bool(type_m.group(1)),
                    "detail": "类型定义",
                    "file": path,
                }
            )
            continue

        fn_m = re.match(
            r"^\s*(export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)",
            line,
        )
        if fn_m:
            symbols.append(
                {
                    "name": fn_m.group(2),
                    "kind": "function",
                    "line": idx,
                    "exported": bool(fn_m.group(1)),
                    "detail": f"function {fn_m.group(2)}({fn_m.group(3).strip()[:36]})",
                    "file": path,
                }
            )
            continue

        arrow_m = re.match(
            r"^\s*(export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>",
            line,
        )
        if arrow_m:
            symbols.append(
                {
                    "name": arrow_m.group(2),
                    "kind": "function",
                    "line": idx,
                    "exported": bool(arrow_m.group(1)),
                    "detail": f"箭头函数 {arrow_m.group(2)}",
                    "file": path,
                }
            )
            continue

        const_m = re.match(r"^\s*export\s+const\s+([A-Z][A-Z0-9_]{1,})\s*=", line)
        if const_m:
            symbols.append(
                {
                    "name": const_m.group(1),
                    "kind": "const",
                    "line": idx,
                    "exported": True,
                    "detail": "导出常量",
                    "file": path,
                }
            )

    return symbols, imports, _estimate_regex_complexity(content, language)


def _parse_go_file(path: str, content: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]], int]:
    symbols: list[dict[str, Any]] = []
    imports: list[dict[str, Any]] = []
    lines = content.splitlines()
    in_import_block = False

    for idx, line in enumerate(lines, start=1):
        stripped = line.strip()
        if stripped.startswith("import ("):
            in_import_block = True
            continue
        if in_import_block:
            if stripped == ")":
                in_import_block = False
                continue
            m = re.search(r'"([^"]+)"', stripped)
            if m:
                imports.append({"raw": m.group(1), "level": 0, "line": idx})
            continue

        single_imp = re.match(r'^import\s+(?:[A-Za-z_]\w*\s+)?"([^"]+)"', stripped)
        if single_imp:
            imports.append({"raw": single_imp.group(1), "level": 0, "line": idx})
            continue

        type_m = re.match(r"^type\s+([A-Za-z_]\w*)\s+(struct|interface)\b", stripped)
        if type_m:
            name = type_m.group(1)
            kind = "interface" if type_m.group(2) == "interface" else "class"
            symbols.append(
                {
                    "name": name,
                    "kind": kind,
                    "line": idx,
                    "exported": name[0].isupper(),
                    "detail": f"Go {type_m.group(2)}",
                    "file": path,
                }
            )
            continue

        fn_m = re.match(r"^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(([^)]*)\)", stripped)
        if fn_m:
            name = fn_m.group(1)
            symbols.append(
                {
                    "name": name,
                    "kind": "function",
                    "line": idx,
                    "exported": name[0].isupper(),
                    "detail": f"func {name}({fn_m.group(2).strip()[:36]})",
                    "file": path,
                }
            )

    return symbols, imports, _estimate_regex_complexity(content, "Go")


def _resolve_import_target(
    source_path: str,
    raw_import: str,
    language: str,
    all_paths: set[str],
    level: int = 0,
) -> str | None:
    source_dir = PurePosixPath(source_path).parent

    def _try_candidates(base_posix: str, exts: list[str]) -> str | None:
        normalized = _normalize_path(base_posix)
        if normalized in all_paths:
            return normalized
        for ext in exts:
            cand = normalized + ext
            if cand in all_paths:
                return cand
        for idx_name in ("index.ts", "index.tsx", "index.js", "__init__.py"):
            cand = f"{normalized}/{idx_name}" if normalized else idx_name
            if cand in all_paths:
                return cand
        return None

    if language in ("TypeScript", "JavaScript"):
        exts = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".json"]
        if raw_import.startswith("."):
            parts = list(source_dir.parts)
            for seg in raw_import.split("/"):
                if seg in ("", "."):
                    continue
                if seg == "..":
                    if parts:
                        parts.pop()
                else:
                    parts.append(seg)
            return _try_candidates("/".join(parts), exts)
        if raw_import.startswith("@/"):
            return _try_candidates("src/" + raw_import[2:], exts)
        return _try_candidates(raw_import, exts)

    if language == "Python":
        exts = [".py"]
        if level > 0:
            parts = list(source_dir.parts)
            for _ in range(max(0, level - 1)):
                if parts:
                    parts.pop()
            mod_part = raw_import.lstrip(".")
            if mod_part:
                parts.extend(mod_part.split("."))
            return _try_candidates("/".join(parts), exts)
        mod_path = raw_import.replace(".", "/")
        found = _try_candidates(mod_path, exts)
        if found:
            return found
        # Try matching suffix against project files (e.g. services.auth -> backend/services/auth.py)
        suffix_py = f"/{mod_path}.py"
        suffix_init = f"/{mod_path}/__init__.py"
        for candidate in sorted(all_paths):
            if candidate == f"{mod_path}.py" or candidate.endswith(suffix_py) or candidate.endswith(suffix_init):
                return candidate
        return None

    if language == "Go":
        pkg_suffix = raw_import.strip("/")
        if not pkg_suffix:
            return None
        last_seg = pkg_suffix.split("/")[-1]
        for candidate in sorted(all_paths):
            if not candidate.endswith(".go") or candidate == source_path:
                continue
            cand_dir = str(PurePosixPath(candidate).parent)
            if cand_dir == pkg_suffix or cand_dir.endswith("/" + pkg_suffix) or cand_dir.endswith("/" + last_seg) or cand_dir == last_seg:
                return candidate
        return None

    return None


def _build_directory_tree(modules: list[dict[str, Any]]) -> dict[str, Any]:
    root: dict[str, Any] = {
        "name": "项目根目录",
        "path": "",
        "type": "dir",
        "children": [],
    }
    dir_map: dict[str, dict[str, Any]] = {"": root}

    for mod in sorted(modules, key=lambda m: m["path"]):
        parts = mod["path"].split("/")
        cur_path = ""
        for folder in parts[:-1]:
            next_path = f"{cur_path}/{folder}" if cur_path else folder
            if next_path not in dir_map:
                node = {
                    "name": folder,
                    "path": next_path,
                    "type": "dir",
                    "children": [],
                }
                dir_map[cur_path]["children"].append(node)
                dir_map[next_path] = node
            cur_path = next_path
        dir_map[cur_path]["children"].append(
            {
                "name": parts[-1],
                "path": mod["path"],
                "type": "file",
                "language": mod["language"],
                "lines": mod["lines"],
                "complexity": mod["complexity"],
            }
        )
    return root


def _build_mermaid(modules: list[dict[str, Any]], edges: list[dict[str, Any]]) -> str:
    lines = ["flowchart LR"]
    id_map: dict[str, str] = {}
    for idx, mod in enumerate(modules, start=1):
        node_id = f"M{idx}"
        id_map[mod["path"]] = node_id
        safe_label = mod["path"].replace('"', "'")
        lines.append(f'  {node_id}["{safe_label}"]')
    if edges:
        for edge in edges:
            src = id_map.get(edge["source"])
            dst = id_map.get(edge["target"])
            if src and dst:
                lines.append(f"  {src} --> {dst}")
    else:
        lines.append('  Note["当前文件间暂无内部依赖连线"]')
    return "\n".join(lines)


def _trace_call_chains(
    entry_points: list[str],
    adjacency: dict[str, list[str]],
    max_depth: int = 5,
) -> list[list[str]]:
    chains: list[list[str]] = []
    for entry in entry_points[:6]:
        queue: deque[list[str]] = deque([[entry]])
        visited_paths = 0
        while queue and visited_paths < 4:
            path = queue.popleft()
            tail = path[-1]
            neighbors = [n for n in adjacency.get(tail, []) if n not in path]
            if not neighbors or len(path) >= max_depth:
                if len(path) > 1 or not adjacency.get(tail):
                    chains.append(path)
                    visited_paths += 1
            else:
                for nxt in neighbors[:3]:
                    queue.append(path + [nxt])
    return chains[:8]


def _build_wiki_markdown(
    project_name: str,
    modules: list[dict[str, Any]],
    edges: list[dict[str, Any]],
    languages: list[dict[str, Any]],
    entry_points: list[str],
    hotspots: list[dict[str, Any]],
    mermaid_diagram: str,
    call_chains: list[list[str]],
) -> str:
    total_lines = sum(m["lines"] for m in modules)
    total_symbols = sum(len(m["symbols"]) for m in modules)

    lang_rows = "\n".join(
        f"| {lang['language']} | {lang['files']} | {lang['lines']} | {lang['percentage']}% |"
        for lang in languages
    )
    entry_list = (
        "\n".join(f"- `{ep}`" for ep in entry_points)
        if entry_points
        else "- 未检测到显式入口文件，建议从入度最低的核心模块开始阅读"
    )

    module_sections: list[str] = []
    for mod in modules:
        sym_preview = ", ".join(s["name"] for s in mod["symbols"][:8]) or "无显式导出符号"
        deps_preview = ", ".join(f"`{d}`" for d in mod["dependencies"]) or "无内部依赖"
        callers_preview = ", ".join(f"`{c}`" for c in mod["dependents"]) or "无上游调用方"
        module_sections.append(
            f"### `{mod['path']}`\n"
            f"- **语言与规模**：{mod['language']} · {mod['lines']} 行 · 复杂度指数 {mod['complexity']}\n"
            f"- **核心导出符号**：{sym_preview}\n"
            f"- **下游依赖模块**：{deps_preview}\n"
            f"- **上游被调用方**：{callers_preview}\n"
        )

    chain_lines = (
        "\n".join(
            f"{idx}. " + " -> ".join(f"`{node}`" for node in chain)
            for idx, chain in enumerate(call_chains, start=1)
        )
        if call_chains
        else "1. 当前模块均为独立单元，无多跳调用链。"
    )

    hotspot_lines = "\n".join(
        f"- `{h['path']}`（复杂度 {h['complexity']}，共 {h['lines']} 行，{h['symbol_count']} 个符号）"
        for h in hotspots[:5]
    )

    reading_order = sorted(
        modules,
        key=lambda m: (0 if m["path"] in entry_points else 1, -len(m["dependencies"]), m["path"]),
    )
    onboarding_steps = "\n".join(
        f"{idx}. 先阅读 `{m['path']}`（{m['language']}，{m['lines']} 行），掌握其导出接口与下游依赖。"
        for idx, m in enumerate(reading_order[:6], start=1)
    )

    return (
        f"# {project_name} — 架构全景文档\n\n"
        f"> 本文档由 **SuperAI 代码解构师** 离线静态分析引擎自动生成，共解析 **{len(modules)}** 个源码文件、"
        f"**{total_lines}** 行代码、**{total_symbols}** 个导出与顶层符号、**{len(edges)}** 条模块依赖连线。\n\n"
        f"## 1. 系统架构总览\n\n"
        f"### 语言分布\n\n"
        f"| 语言 | 文件数 | 代码行数 | 占比 |\n"
        f"| :--- | ---: | ---: | ---: |\n"
        f"{lang_rows}\n\n"
        f"### 系统入口识别\n\n"
        f"{entry_list}\n\n"
        f"### 模块依赖调用拓扑图\n\n"
        f"```mermaid\n{mermaid_diagram}\n```\n\n"
        f"## 2. 核心模块手册\n\n"
        f"{''.join(module_sections)}\n"
        f"## 3. 关键数据流与调用链\n\n"
        f"{chain_lines}\n\n"
        f"## 4. 新人入职 30 分钟上手指南\n\n"
        f"### 推荐阅读顺序\n\n"
        f"{onboarding_steps}\n\n"
        f"### 复杂度热点提示\n\n"
        f"{hotspot_lines}\n"
    )


def analyze_repository(req: AnalyzeRepoRequest) -> dict[str, Any]:
    filtered_files: list[tuple[str, str]] = []
    seen_paths: set[str] = set()
    for item in req.files:
        norm = _normalize_path(item.path)
        if _is_excluded(norm, req.exclude_patterns):
            continue
        if norm in seen_paths:
            continue
        seen_paths.add(norm)
        filtered_files.append((norm, item.content))

    if not filtered_files:
        raise HTTPException(status_code=400, detail="未提供可解析的源码文件")

    all_paths = {p for p, _ in filtered_files}
    raw_modules: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []
    edge_dedup: set[tuple[str, str]] = set()
    all_symbols: list[dict[str, Any]] = []

    adjacency: dict[str, list[str]] = defaultdict(list)
    reverse_adj: dict[str, list[str]] = defaultdict(list)
    lang_stats: dict[str, dict[str, int]] = defaultdict(lambda: {"files": 0, "lines": 0})

    for path, content in filtered_files:
        language = _detect_language(path)
        lines_count = len(content.splitlines()) if content else 0
        lang_stats[language]["files"] += 1
        lang_stats[language]["lines"] += lines_count

        if language == "Python":
            symbols, raw_imports, complexity = _parse_python_file(path, content)
        elif language in ("TypeScript", "JavaScript"):
            symbols, raw_imports, complexity = _parse_ts_js_file(path, content, language)
        elif language == "Go":
            symbols, raw_imports, complexity = _parse_go_file(path, content)
        else:
            symbols, raw_imports, complexity = [], [], 1

        internal_deps: list[str] = []
        external_deps: list[str] = []
        for imp in raw_imports:
            target = _resolve_import_target(
                path,
                imp["raw"],
                language,
                all_paths,
                level=imp.get("level", 0),
            )
            if target and target != path:
                if target not in internal_deps:
                    internal_deps.append(target)
                pair = (path, target)
                if pair not in edge_dedup:
                    edge_dedup.add(pair)
                    edges.append(
                        {
                            "source": path,
                            "target": target,
                            "raw_import": imp["raw"],
                            "line": imp["line"],
                        }
                    )
                    adjacency[path].append(target)
                    reverse_adj[target].append(path)
            else:
                if imp["raw"] and imp["raw"] not in external_deps:
                    external_deps.append(imp["raw"])

        all_symbols.extend(symbols)
        raw_modules.append(
            {
                "path": path,
                "name": PurePosixPath(path).name,
                "directory": str(PurePosixPath(path).parent) if "/" in path else "根目录",
                "language": language,
                "lines": lines_count,
                "complexity": complexity,
                "symbols": symbols,
                "dependencies": internal_deps,
                "external_imports": external_deps,
                "dependents": [],
            }
        )

    for mod in raw_modules:
        mod["dependents"] = sorted(reverse_adj.get(mod["path"], []))

    total_lines = max(1, sum(m["lines"] for m in raw_modules))
    languages = sorted(
        [
            {
                "language": lang,
                "files": stat["files"],
                "lines": stat["lines"],
                "percentage": round(stat["lines"] * 100.0 / total_lines, 1),
            }
            for lang, stat in lang_stats.items()
        ],
        key=lambda x: (-x["lines"], x["language"]),
    )

    entry_points: list[str] = []
    for mod in raw_modules:
        lower_name = mod["name"].lower()
        if lower_name in ENTRY_BASENAMES or (len(mod["dependents"]) == 0 and len(mod["dependencies"]) > 0):
            entry_points.append(mod["path"])
    if not entry_points and raw_modules:
        entry_points.append(raw_modules[0]["path"])

    hotspots = sorted(
        [
            {
                "path": m["path"],
                "language": m["language"],
                "complexity": m["complexity"],
                "lines": m["lines"],
                "symbol_count": len(m["symbols"]),
            }
            for m in raw_modules
        ],
        key=lambda x: (-x["complexity"], -x["lines"]),
    )[:8]

    directory_tree = _build_directory_tree(raw_modules)
    mermaid_diagram = _build_mermaid(raw_modules, edges)
    call_chains = _trace_call_chains(entry_points, adjacency)
    wiki_markdown = _build_wiki_markdown(
        project_name=req.project_name,
        modules=raw_modules,
        edges=edges,
        languages=languages,
        entry_points=entry_points,
        hotspots=hotspots,
        mermaid_diagram=mermaid_diagram,
        call_chains=call_chains,
    )

    return {
        "project_name": req.project_name,
        "generated_at": _now_iso(),
        "summary": {
            "file_count": len(raw_modules),
            "total_lines": sum(m["lines"] for m in raw_modules),
            "symbol_count": len(all_symbols),
            "edge_count": len(edges),
            "entry_point_count": len(entry_points),
            "max_complexity": hotspots[0]["complexity"] if hotspots else 1,
        },
        "languages": languages,
        "directory_tree": directory_tree,
        "entry_points": entry_points,
        "hotspots": hotspots,
        "modules": raw_modules,
        "edges": edges,
        "symbols": all_symbols,
        "call_chains": call_chains,
        "mermaid_diagram": mermaid_diagram,
        "wiki_markdown": wiki_markdown,
    }


app = FastAPI(
    title="SuperAI 代码解构师本地分析服务",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4173",
        "http://localhost:4173",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

PRESETS_STORE: dict[str, dict[str, Any]] = {
    "preset-standard": {
        "id": "preset-standard",
        "name": "全量架构全景模式",
        "description": "完整提取全仓模块调用图、符号清单、数据流与新人上手手册",
        "wiki_depth": "comprehensive",
        "exclude_patterns": ["node_modules", "dist", "build", "coverage"],
        "include_mermaid": True,
        "created_at": _now_iso(),
    },
    "preset-onboarding": {
        "id": "preset-onboarding",
        "name": "新人快速上手模式",
        "description": "聚焦入口文件、核心调用链与高复杂度热点，便于快速理解项目",
        "wiki_depth": "onboarding_guide",
        "exclude_patterns": ["node_modules", "dist", "build", "tests"],
        "include_mermaid": True,
        "created_at": _now_iso(),
    },
}

JOBS_STORE: dict[str, dict[str, Any]] = {}


@app.get("/api/health")
def get_health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "superai-repowiki-bridge",
        "version": "1.0.0",
        "mode": "offline_static",
        "presets_count": len(PRESETS_STORE),
        "jobs_count": len(JOBS_STORE),
        "timestamp": _now_iso(),
    }


@app.get("/api/presets")
def list_presets() -> dict[str, Any]:
    return {"presets": list(PRESETS_STORE.values())}


@app.post("/api/presets", status_code=201)
def create_preset(payload: PresetCreateRequest) -> dict[str, Any]:
    preset_id = f"preset-{uuid.uuid4().hex[:8]}"
    record = {
        "id": preset_id,
        "name": payload.name.strip(),
        "description": payload.description.strip(),
        "wiki_depth": payload.wiki_depth,
        "exclude_patterns": payload.exclude_patterns,
        "include_mermaid": payload.include_mermaid,
        "created_at": _now_iso(),
    }
    PRESETS_STORE[preset_id] = record
    return record


@app.delete("/api/presets/{preset_id}")
def delete_preset(preset_id: str) -> dict[str, Any]:
    if preset_id not in PRESETS_STORE:
        raise HTTPException(status_code=404, detail="未找到指定的分析方案")
    deleted = PRESETS_STORE.pop(preset_id)
    return {"deleted": True, "id": deleted["id"]}


@app.post("/api/repo/analyze")
def repo_analyze(payload: AnalyzeRepoRequest) -> dict[str, Any]:
    return analyze_repository(payload)


def _create_and_run_job(payload: JobCreateRequest) -> dict[str, Any]:
    job_id = f"job-{uuid.uuid4().hex[:10]}"
    analysis = analyze_repository(
        AnalyzeRepoRequest(
            project_name=payload.project_name,
            files=payload.files,
            wiki_depth=payload.wiki_depth,
            exclude_patterns=payload.exclude_patterns,
        )
    )
    job = {
        "id": job_id,
        "project_name": payload.project_name,
        "status": "completed",
        "progress": 100,
        "created_at": _now_iso(),
        "completed_at": _now_iso(),
        "summary": analysis["summary"],
        "result": analysis,
    }
    JOBS_STORE[job_id] = job
    return job


@app.get("/api/jobs")
def list_jobs() -> dict[str, Any]:
    items = [
        {
            "id": j["id"],
            "project_name": j["project_name"],
            "status": j["status"],
            "progress": j["progress"],
            "created_at": j["created_at"],
            "summary": j["summary"],
        }
        for j in JOBS_STORE.values()
    ]
    return {"jobs": items}


@app.post("/api/jobs", status_code=201)
def create_job(payload: JobCreateRequest) -> dict[str, Any]:
    return _create_and_run_job(payload)


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str) -> dict[str, Any]:
    if job_id not in JOBS_STORE:
        raise HTTPException(status_code=404, detail="未找到指定的分析任务")
    return JOBS_STORE[job_id]


@app.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: str) -> dict[str, Any]:
    if job_id not in JOBS_STORE:
        raise HTTPException(status_code=404, detail="未找到指定的分析任务")
    job = JOBS_STORE[job_id]
    job["status"] = "cancelled"
    return {"id": job_id, "status": job["status"]}


@app.post("/api/batch", status_code=201)
def create_batch(payload: BatchCreateRequest) -> dict[str, Any]:
    if not payload.items:
        raise HTTPException(status_code=400, detail="批量任务列表不能为空")
    created = [_create_and_run_job(item) for item in payload.items]
    return {
        "batch_id": f"batch-{uuid.uuid4().hex[:8]}",
        "count": len(created),
        "jobs": [
            {
                "id": j["id"],
                "project_name": j["project_name"],
                "status": j["status"],
                "summary": j["summary"],
            }
            for j in created
        ],
    }
