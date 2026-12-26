import type { AnalysisReport, QACitation, QAEntry } from '../types';

function extractTokens(question: string): string[] {
  const cleaned = question
    .replace(/[？?！!，,。.：:；;（）()【】[\]"'“”‘’]/g, ' ')
    .trim();
  const rawParts = cleaned.split(/\s+/).filter(Boolean);
  const stopWords = new Set([
    '什么',
    '哪些',
    '哪里',
    '怎么',
    '如何',
    '为什么',
    '这个',
    '项目',
    '代码',
    '文件',
    '模块',
    '函数',
    '定义',
    '依赖',
    '调用',
    '在',
    '的',
    '是',
    '有',
    '吗',
    '请问',
    '帮我',
    '查找',
    '看一下',
  ]);
  const tokens: string[] = [];
  for (const part of rawParts) {
    if (part.length >= 2 && !stopWords.has(part)) {
      tokens.push(part.toLowerCase());
    }
  }
  return tokens;
}

export function answerRepoQuestion(report: AnalysisReport, question: string): QAEntry {
  const trimmed = question.trim();
  const lower = trimmed.toLowerCase();
  const citations: QACitation[] = [];
  const answerLines: string[] = [];

  // 1. Entry points intent
  if (/入口|启动|entry|main|从哪开始|上手/.test(lower)) {
    answerLines.push(
      `本项目共识别出 ${report.entryPoints.length} 个核心入口文件：${report.entryPoints
        .map((e) => `「${e}」`)
        .join('、')}。建议优先从入口文件顺着调用链向下阅读。`,
    );
    for (const ep of report.entryPoints.slice(0, 4)) {
      const mod = report.modules.find((m) => m.path === ep);
      if (mod) {
        const firstSym = mod.symbols[0];
        citations.push({
          file: mod.path,
          line: firstSym?.line ?? 1,
          snippet: mod.content.split(/\r?\n/)[(firstSym?.line ?? 1) - 1]?.trim() || mod.path,
          reason: `入口文件（下游依赖 ${mod.dependencies.length} 个模块）`,
        });
      }
    }
  }

  // 2. Complexity / hotspots intent
  if (/复杂|热点|风险|难懂|瓶颈|重构|complexity|hotspot/.test(lower)) {
    const top = report.hotspots.slice(0, 3);
    answerLines.push(
      `当前复杂度最高的热点模块为：${top
        .map((h) => `「${h.path}」（复杂度 ${h.complexity}，${h.lines} 行）`)
        .join('；')}。建议在代码评审和单元测试中重点覆盖。`,
    );
    for (const h of top) {
      const mod = report.modules.find((m) => m.path === h.path);
      citations.push({
        file: h.path,
        line: mod?.symbols[0]?.line ?? 1,
        snippet: `复杂度指数 ${h.complexity} · ${h.symbolCount} 个符号`,
        reason: '复杂度热点文件',
      });
    }
  }

  // 3. Direct symbol / file / keyword retrieval
  const tokens = extractTokens(trimmed);
  const matchedSymbols = report.symbols.filter((sym) => {
    const symLower = sym.name.toLowerCase();
    return (
      lower.includes(symLower) ||
      tokens.some((t) => symLower.includes(t) || t.includes(symLower))
    );
  });

  if (matchedSymbols.length > 0) {
    const topSyms = matchedSymbols.slice(0, 5);
    answerLines.push(
      `定位到 ${matchedSymbols.length} 个相关符号定义：` +
        topSyms.map((s) => `「${s.name}」位于 ${s.file} 第 ${s.line} 行`).join('；') +
        '。',
    );
    for (const sym of topSyms) {
      const mod = report.modules.find((m) => m.path === sym.file);
      const codeLine = mod?.content.split(/\r?\n/)[sym.line - 1]?.trim() ?? sym.detail;
      citations.push({
        file: sym.file,
        line: sym.line,
        snippet: codeLine,
        reason: `符号定义：${sym.name}（${sym.detail}）`,
      });
    }
  }

  // 4. Module dependency lookup
  const matchedModules = report.modules.filter((m) => {
    const pathLower = m.path.toLowerCase();
    const nameLower = m.name.toLowerCase();
    const stem = nameLower.replace(/\.[^.]+$/, '');
    return (
      lower.includes(nameLower) ||
      (stem.length >= 3 && lower.includes(stem)) ||
      tokens.some((t) => pathLower.includes(t))
    );
  });

  if (matchedModules.length > 0 && (/依赖|调用|上下游|关联|引用|import|谁用/.test(lower) || matchedSymbols.length === 0)) {
    for (const mod of matchedModules.slice(0, 3)) {
      const depsText = mod.dependencies.length ? mod.dependencies.join('、') : '无内部依赖';
      const callersText = mod.dependents.length ? mod.dependents.join('、') : '无上游调用方';
      answerLines.push(
        `模块「${mod.path}」（${mod.language}，${mod.lines} 行）：下游依赖【${depsText}】；被【${callersText}】调用。`,
      );
      citations.push({
        file: mod.path,
        line: 1,
        snippet: `${mod.symbols.length} 个符号 · 复杂度 ${mod.complexity}`,
        reason: '匹配到的核心模块',
      });
    }
  }

  // 5. Fallback full-text line search across all source files
  if (citations.length === 0 && tokens.length > 0) {
    for (const mod of report.modules) {
      const lines = mod.content.split(/\r?\n/);
      for (let idx = 0; idx < lines.length; idx += 1) {
        const lineLower = lines[idx].toLowerCase();
        const hit = tokens.find((t) => lineLower.includes(t));
        if (hit) {
          citations.push({
            file: mod.path,
            line: idx + 1,
            snippet: lines[idx].trim().slice(0, 100),
            reason: `源码关键词命中：「${hit}」`,
          });
          if (citations.length >= 6) break;
        }
      }
      if (citations.length >= 6) break;
    }
    if (citations.length > 0) {
      answerLines.push(
        `在源码全文检索中找到 ${citations.length} 处相关实现片段，点击下方引用可直接跳转对应代码行。`,
      );
    }
  }

  if (answerLines.length === 0) {
    answerLines.push(
      `暂未直接匹配到「${trimmed}」。当前项目包含 ${report.summary.fileCount} 个文件、${report.summary.symbolCount} 个符号，建议尝试询问具体函数/类名（如 ${
        report.symbols[0]?.name ?? '入口函数'
      }），或询问“系统入口在哪里”、“哪些模块复杂度最高”。`,
    );
  }

  // Deduplicate citations by file + line
  const deduped: QACitation[] = [];
  const seenKey = new Set<string>();
  for (const c of citations) {
    const key = `${c.file}:${c.line}`;
    if (!seenKey.has(key)) {
      seenKey.add(key);
      deduped.push(c);
    }
  }

  return {
    id: `qa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    question: trimmed,
    answer: answerLines.join('\n\n'),
    citations: deduped.slice(0, 6),
    timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
  };
}
