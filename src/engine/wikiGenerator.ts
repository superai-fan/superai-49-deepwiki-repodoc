import type { AnalysisReport, ModuleNode } from '../types';

export function inferModuleRole(mod: ModuleNode, entryPoints: string[]): string {
  const lowerPath = mod.path.toLowerCase();
  if (entryPoints.includes(mod.path)) {
    return '系统入口与主流程编排层';
  }
  if (lowerPath.includes('service') || lowerPath.includes('engine') || lowerPath.includes('core')) {
    return '核心业务规则与领域服务层';
  }
  if (lowerPath.includes('component') || lowerPath.includes('view') || lowerPath.includes('page')) {
    return '界面交互与视图组件层';
  }
  if (lowerPath.includes('router') || lowerPath.includes('api') || lowerPath.includes('gateway')) {
    return '路由分发与接口接入层';
  }
  if (lowerPath.includes('util') || lowerPath.includes('helper') || lowerPath.includes('format')) {
    return '通用工具与基础能力层';
  }
  if (lowerPath.includes('store') || lowerPath.includes('repo') || lowerPath.includes('model')) {
    return '数据模型与状态存储层';
  }
  if (mod.dependencies.length === 0 && mod.dependents.length > 0) {
    return '基础共享依赖模块';
  }
  return '业务功能实现模块';
}

export function computeOnboardingReadingOrder(report: Omit<AnalysisReport, 'wikiMarkdown'>): ModuleNode[] {
  const entrySet = new Set(report.entryPoints);
  return [...report.modules].sort((a, b) => {
    const aEntry = entrySet.has(a.path) ? 0 : 1;
    const bEntry = entrySet.has(b.path) ? 0 : 1;
    if (aEntry !== bEntry) return aEntry - bEntry;
    if (b.dependencies.length !== a.dependencies.length) {
      return b.dependencies.length - a.dependencies.length;
    }
    return b.dependents.length - a.dependents.length || a.path.localeCompare(b.path);
  });
}

export function buildWikiMarkdown(report: Omit<AnalysisReport, 'wikiMarkdown'>): string {
  const langTable = report.languages
    .map((l) => `| ${l.language} | ${l.files} | ${l.lines} | ${l.percentage}% |`)
    .join('\n');

  const entryList = report.entryPoints.length
    ? report.entryPoints.map((ep) => `- \`${ep}\``).join('\n')
    : '- 未检测到显式入口文件';

  const moduleDocs = report.modules
    .map((mod) => {
      const role = inferModuleRole(mod, report.entryPoints);
      const syms =
        mod.symbols.length > 0
          ? mod.symbols.slice(0, 10).map((s) => `\`${s.name}\`（第 ${s.line} 行）`).join('、')
          : '无显式导出符号';
      const deps =
        mod.dependencies.length > 0
          ? mod.dependencies.map((d) => `\`${d}\``).join('、')
          : '无内部依赖';
      const callers =
        mod.dependents.length > 0
          ? mod.dependents.map((c) => `\`${c}\``).join('、')
          : '无上游调用方';
      return [
        `### \`${mod.path}\``,
        `- **模块定位**：${role}`,
        `- **语言与规模**：${mod.language} · ${mod.lines} 行 · 复杂度指数 ${mod.complexity}`,
        `- **核心导出符号**：${syms}`,
        `- **下游依赖模块**：${deps}`,
        `- **上游调用方**：${callers}`,
        '',
      ].join('\n');
    })
    .join('\n');

  const chainDocs = report.callChains.length
    ? report.callChains
        .map((chain, idx) => `${idx + 1}. ${chain.map((n) => `\`${n}\``).join(' -> ')}`)
        .join('\n')
    : '1. 当前文件集合暂未构成多跳调用链。';

  const readingOrder = computeOnboardingReadingOrder(report);
  const onboardingDocs = readingOrder
    .slice(0, 6)
    .map(
      (m, idx) =>
        `${idx + 1}. **阅读 \`${m.path}\`**（${inferModuleRole(m, report.entryPoints)}，${m.lines} 行）：重点查看 ${
          m.symbols
            .slice(0, 3)
            .map((s) => `\`${s.name}\``)
            .join('、') || '核心流程逻辑'
        }。`,
    )
    .join('\n');

  const hotspotDocs = report.hotspots
    .slice(0, 5)
    .map(
      (h) =>
        `- \`${h.path}\`：复杂度指数 **${h.complexity}**（${h.language}，${h.lines} 行，${h.symbolCount} 个符号）`,
    )
    .join('\n');

  return [
    `# ${report.projectName} — 架构全景文档`,
    '',
    `> 由 **SuperAI 代码解构师** 离线静态解析生成，覆盖 **${report.summary.fileCount}** 个源码文件、**${report.summary.totalLines}** 行代码、**${report.summary.symbolCount}** 个关键符号、**${report.summary.edgeCount}** 条模块依赖关系。`,
    '',
    '## 1. 系统架构总览',
    '',
    '### 语言分布统计',
    '',
    '| 语言 | 文件数 | 代码行数 | 占比 |',
    '| :--- | ---: | ---: | ---: |',
    langTable,
    '',
    '### 系统入口文件',
    '',
    entryList,
    '',
    '### 模块调用拓扑图',
    '',
    '```mermaid',
    report.mermaidDiagram,
    '```',
    '',
    '## 2. 核心模块手册',
    '',
    moduleDocs,
    '## 3. 关键数据流与调用链',
    '',
    chainDocs,
    '',
    '## 4. 新人入职 30 分钟上手指南',
    '',
    '### 建议阅读路线',
    '',
    onboardingDocs,
    '',
    '### 复杂度热点关注清单',
    '',
    hotspotDocs,
    '',
  ].join('\n');
}
