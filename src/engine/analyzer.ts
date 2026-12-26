import type {
  AnalysisReport,
  ComplexityHotspot,
  DependencyEdge,
  DirectoryNode,
  LanguageStat,
  ModuleNode,
  SourceFile,
  SymbolItem,
} from '../types';
import { buildWikiMarkdown } from './wikiGenerator';

const EXT_TO_LANG: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.py': 'Python',
  '.go': 'Go',
  '.json': 'JSON',
  '.css': 'CSS',
  '.scss': 'CSS',
  '.html': 'HTML',
  '.md': 'Markdown',
  '.sql': 'SQL',
  '.yaml': 'YAML',
  '.yml': 'YAML',
};

const ENTRY_BASENAMES = new Set([
  'main.ts',
  'main.tsx',
  'index.ts',
  'index.tsx',
  'app.ts',
  'app.tsx',
  'main.js',
  'index.js',
  'server.ts',
  'server.js',
  'main.py',
  'app.py',
  'server.py',
  'cli.py',
  'main.go',
]);

interface RawImport {
  raw: string;
  level: number;
  line: number;
}

export function normalizeRepoPath(rawPath: string): string {
  let cleaned = rawPath.replace(/\\/g, '/').trim();
  while (cleaned.startsWith('./')) {
    cleaned = cleaned.slice(2);
  }
  cleaned = cleaned.replace(/^\/+/, '');
  return cleaned || 'untitled.txt';
}

export function detectLanguage(filePath: string): string {
  const dot = filePath.lastIndexOf('.');
  if (dot < 0) return '其他';
  const ext = filePath.slice(dot).toLowerCase();
  return EXT_TO_LANG[ext] ?? '其他';
}

function getFileName(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx >= 0 ? filePath.slice(idx + 1) : filePath;
}

function getDirName(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx >= 0 ? filePath.slice(0, idx) : '';
}

function isExcluded(filePath: string, excludePatterns: string[]): boolean {
  if (!excludePatterns.length) return false;
  const segments = filePath.split('/');
  for (const rawPattern of excludePatterns) {
    const token = rawPattern.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!token) continue;
    if (segments.includes(token) || filePath.startsWith(`${token}/`)) {
      return true;
    }
    if (token.startsWith('*.') && filePath.endsWith(token.slice(1))) {
      return true;
    }
  }
  return false;
}

function stripCommentsAndStrings(code: string, language: string): string {
  let cleaned = code;
  if (language === 'Python') {
    cleaned = cleaned.replace(/#.*$/gm, '');
  } else {
    cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  }
  cleaned = cleaned.replace(/(['"`])(?:\\.|(?!\1).)*\1/g, "''");
  return cleaned;
}

function computeComplexity(code: string, language: string): number {
  const cleaned = stripCommentsAndStrings(code, language);
  let pattern: RegExp;
  if (language === 'Python') {
    pattern = /\b(?:if|elif|for|while|except|and|or|case)\b/g;
  } else if (language === 'Go') {
    pattern = /\b(?:if|for|case|select)\b|&&|\|\|/g;
  } else if (language === 'TypeScript' || language === 'JavaScript') {
    pattern = /\b(?:if|for|while|case|catch)\b|&&|\|\||\?(?!\.|:)/g;
  } else {
    return 1;
  }
  const matches = cleaned.match(pattern);
  return 1 + (matches ? matches.length : 0);
}

function parseTsJs(filePath: string, content: string): { symbols: SymbolItem[]; imports: RawImport[] } {
  const symbols: SymbolItem[] = [];
  const imports: RawImport[] = [];
  const lines = content.split(/\r?\n/);

  const importRegex = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g;

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    importRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = importRegex.exec(line)) !== null) {
      const target = match[1] || match[2];
      if (target) {
        imports.push({ raw: target, level: 0, line: lineNo });
      }
    }

    const clsMatch = line.match(/^\s*(export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/);
    if (clsMatch) {
      symbols.push({
        name: clsMatch[2],
        kind: 'class',
        line: lineNo,
        exported: Boolean(clsMatch[1]),
        detail: '类定义',
        file: filePath,
      });
      return;
    }

    const ifaceMatch = line.match(/^\s*(export\s+)?interface\s+([A-Za-z_$][\w$]*)/);
    if (ifaceMatch) {
      symbols.push({
        name: ifaceMatch[2],
        kind: 'interface',
        line: lineNo,
        exported: Boolean(ifaceMatch[1]),
        detail: '接口契约',
        file: filePath,
      });
      return;
    }

    const typeMatch = line.match(/^\s*(export\s+)?type\s+([A-Za-z_$][\w$]*)\s*=/);
    if (typeMatch) {
      symbols.push({
        name: typeMatch[2],
        kind: 'type',
        line: lineNo,
        exported: Boolean(typeMatch[1]),
        detail: '类型定义',
        file: filePath,
      });
      return;
    }

    const fnMatch = line.match(
      /^\s*(export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/,
    );
    if (fnMatch) {
      symbols.push({
        name: fnMatch[2],
        kind: 'function',
        line: lineNo,
        exported: Boolean(fnMatch[1]),
        detail: `function ${fnMatch[2]}(${fnMatch[3].trim().slice(0, 32)})`,
        file: filePath,
      });
      return;
    }

    const arrowMatch = line.match(
      /^\s*(export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/,
    );
    if (arrowMatch) {
      symbols.push({
        name: arrowMatch[2],
        kind: 'function',
        line: lineNo,
        exported: Boolean(arrowMatch[1]),
        detail: `函数组件 / 箭头函数 ${arrowMatch[2]}`,
        file: filePath,
      });
      return;
    }

    const constMatch = line.match(/^\s*export\s+const\s+([A-Z][A-Z0-9_]{1,})\s*=/);
    if (constMatch) {
      symbols.push({
        name: constMatch[1],
        kind: 'const',
        line: lineNo,
        exported: true,
        detail: '导出常量',
        file: filePath,
      });
    }
  });

  return { symbols, imports };
}

function parsePython(filePath: string, content: string): { symbols: SymbolItem[]; imports: RawImport[] } {
  const symbols: SymbolItem[] = [];
  const imports: RawImport[] = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;

    const fromMatch = line.match(/^\s*from\s+(\.*[\w.]*)\s+import\s+(.+)/);
    if (fromMatch) {
      const raw = fromMatch[1];
      let level = 0;
      while (level < raw.length && raw[level] === '.') level += 1;
      imports.push({ raw, level, line: lineNo });
      return;
    }

    const importMatch = line.match(/^\s*import\s+([\w.,\s]+)/);
    if (importMatch) {
      const items = importMatch[1].split(',');
      for (const item of items) {
        const mod = item.trim().split(/\s+as\s+/)[0]?.trim();
        if (mod) {
          imports.push({ raw: mod, level: 0, line: lineNo });
        }
      }
      return;
    }

    const clsMatch = line.match(/^class\s+([A-Za-z_]\w*)/);
    if (clsMatch) {
      const name = clsMatch[1];
      symbols.push({
        name,
        kind: 'class',
        line: lineNo,
        exported: !name.startsWith('_'),
        detail: '业务类定义',
        file: filePath,
      });
      return;
    }

    const fnMatch = line.match(/^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/);
    if (fnMatch) {
      const name = fnMatch[1];
      symbols.push({
        name,
        kind: 'function',
        line: lineNo,
        exported: !name.startsWith('_'),
        detail: `def ${name}(${fnMatch[2].trim().slice(0, 32)})`,
        file: filePath,
      });
      return;
    }

    const constMatch = line.match(/^([A-Z][A-Z0-9_]{1,})\s*=/);
    if (constMatch) {
      symbols.push({
        name: constMatch[1],
        kind: 'const',
        line: lineNo,
        exported: true,
        detail: '模块常量',
        file: filePath,
      });
    }
  });

  return { symbols, imports };
}

function parseGo(filePath: string, content: string): { symbols: SymbolItem[]; imports: RawImport[] } {
  const symbols: SymbolItem[] = [];
  const imports: RawImport[] = [];
  const lines = content.split(/\r?\n/);
  let inImportBlock = false;

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    const trimmed = line.trim();

    if (trimmed.startsWith('import (')) {
      inImportBlock = true;
      return;
    }
    if (inImportBlock) {
      if (trimmed === ')') {
        inImportBlock = false;
        return;
      }
      const m = trimmed.match(/"([^"]+)"/);
      if (m) {
        imports.push({ raw: m[1], level: 0, line: lineNo });
      }
      return;
    }

    const singleImp = trimmed.match(/^import\s+(?:[A-Za-z_]\w*\s+)?"([^"]+)"/);
    if (singleImp) {
      imports.push({ raw: singleImp[1], level: 0, line: lineNo });
      return;
    }

    const typeMatch = trimmed.match(/^type\s+([A-Za-z_]\w*)\s+(struct|interface)\b/);
    if (typeMatch) {
      const name = typeMatch[1];
      const kind = typeMatch[2] === 'interface' ? 'interface' : 'class';
      symbols.push({
        name,
        kind,
        line: lineNo,
        exported: name[0] === name[0].toUpperCase(),
        detail: `Go ${typeMatch[2]}`,
        file: filePath,
      });
      return;
    }

    const fnMatch = trimmed.match(/^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(([^)]*)\)/);
    if (fnMatch) {
      const name = fnMatch[1];
      symbols.push({
        name,
        kind: 'function',
        line: lineNo,
        exported: name[0] === name[0].toUpperCase(),
        detail: `func ${name}(${fnMatch[2].trim().slice(0, 32)})`,
        file: filePath,
      });
    }
  });

  return { symbols, imports };
}

function resolveImportTarget(
  sourcePath: string,
  rawImport: string,
  language: string,
  allPaths: Set<string>,
  level: number,
): string | null {
  const sourceDir = getDirName(sourcePath);

  const tryCandidates = (basePath: string, exts: string[]): string | null => {
    const norm = normalizeRepoPath(basePath);
    if (allPaths.has(norm)) return norm;
    for (const ext of exts) {
      const cand = `${norm}${ext}`;
      if (allPaths.has(cand)) return cand;
    }
    for (const idxName of ['index.ts', 'index.tsx', 'index.js', '__init__.py']) {
      const cand = norm ? `${norm}/${idxName}` : idxName;
      if (allPaths.has(cand)) return cand;
    }
    return null;
  };

  if (language === 'TypeScript' || language === 'JavaScript') {
    const exts = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.json'];
    if (rawImport.startsWith('.')) {
      const parts = sourceDir ? sourceDir.split('/') : [];
      for (const seg of rawImport.split('/')) {
        if (!seg || seg === '.') continue;
        if (seg === '..') {
          parts.pop();
        } else {
          parts.push(seg);
        }
      }
      return tryCandidates(parts.join('/'), exts);
    }
    if (rawImport.startsWith('@/')) {
      return tryCandidates(`src/${rawImport.slice(2)}`, exts);
    }
    return tryCandidates(rawImport, exts);
  }

  if (language === 'Python') {
    const exts = ['.py'];
    if (level > 0) {
      const parts = sourceDir ? sourceDir.split('/') : [];
      for (let i = 0; i < Math.max(0, level - 1); i += 1) {
        parts.pop();
      }
      const modName = rawImport.replace(/^\.+/, '');
      if (modName) {
        parts.push(...modName.split('.'));
      }
      return tryCandidates(parts.join('/'), exts);
    }
    const modPath = rawImport.replace(/\./g, '/');
    const direct = tryCandidates(modPath, exts);
    if (direct) return direct;

    const sortedPaths = Array.from(allPaths).sort();
    for (const candidate of sortedPaths) {
      if (
        candidate === `${modPath}.py` ||
        candidate.endsWith(`/${modPath}.py`) ||
        candidate.endsWith(`/${modPath}/__init__.py`)
      ) {
        return candidate;
      }
    }
    return null;
  }

  if (language === 'Go') {
    const cleaned = rawImport.replace(/^\/+|\/+$/g, '');
    if (!cleaned) return null;
    const lastSeg = cleaned.split('/').pop() ?? cleaned;
    const sortedPaths = Array.from(allPaths).sort();
    for (const candidate of sortedPaths) {
      if (!candidate.endsWith('.go') || candidate === sourcePath) continue;
      const candDir = getDirName(candidate);
      if (
        candDir === cleaned ||
        candDir.endsWith(`/${cleaned}`) ||
        candDir === lastSeg ||
        candDir.endsWith(`/${lastSeg}`)
      ) {
        return candidate;
      }
    }
    return null;
  }

  return null;
}

function buildDirectoryTree(modules: ModuleNode[]): DirectoryNode {
  const root: DirectoryNode = {
    name: '项目根目录',
    path: '',
    type: 'dir',
    children: [],
  };
  const dirMap = new Map<string, DirectoryNode>();
  dirMap.set('', root);

  const sorted = [...modules].sort((a, b) => a.path.localeCompare(b.path));
  for (const mod of sorted) {
    const parts = mod.path.split('/');
    let cur = '';
    for (let i = 0; i < parts.length - 1; i += 1) {
      const folder = parts[i];
      const next = cur ? `${cur}/${folder}` : folder;
      if (!dirMap.has(next)) {
        const dirNode: DirectoryNode = {
          name: folder,
          path: next,
          type: 'dir',
          children: [],
        };
        dirMap.get(cur)?.children?.push(dirNode);
        dirMap.set(next, dirNode);
      }
      cur = next;
    }
    dirMap.get(cur)?.children?.push({
      name: parts[parts.length - 1],
      path: mod.path,
      type: 'file',
      language: mod.language,
      lines: mod.lines,
      complexity: mod.complexity,
    });
  }

  return root;
}

function buildMermaidDiagram(modules: ModuleNode[], edges: DependencyEdge[]): string {
  const lines: string[] = ['flowchart LR'];
  const idMap = new Map<string, string>();
  modules.forEach((mod, idx) => {
    const id = `M${idx + 1}`;
    idMap.set(mod.path, id);
    const label = mod.path.replace(/"/g, "'");
    lines.push(`  ${id}["${label}"]`);
  });

  if (edges.length > 0) {
    for (const edge of edges) {
      const src = idMap.get(edge.source);
      const dst = idMap.get(edge.target);
      if (src && dst) {
        lines.push(`  ${src} --> ${dst}`);
      }
    }
  } else {
    lines.push('  Note["当前导入文件间暂无内部依赖连线"]');
  }

  return lines.join('\n');
}

function traceCallChains(entryPoints: string[], adjacency: Map<string, string[]>): string[][] {
  const chains: string[][] = [];
  for (const entry of entryPoints.slice(0, 6)) {
    const queue: string[][] = [[entry]];
    let found = 0;
    while (queue.length > 0 && found < 4) {
      const current = queue.shift()!;
      const tail = current[current.length - 1];
      const nextList = (adjacency.get(tail) ?? []).filter((n) => !current.includes(n));
      if (nextList.length === 0 || current.length >= 5) {
        if (current.length > 1 || (adjacency.get(tail) ?? []).length === 0) {
          chains.push(current);
          found += 1;
        }
      } else {
        for (const nxt of nextList.slice(0, 3)) {
          queue.push([...current, nxt]);
        }
      }
    }
  }
  return chains.slice(0, 8);
}

export function analyzeCodebase(
  files: SourceFile[],
  projectName = '本地代码项目',
  excludePatterns: string[] = ['node_modules', 'dist', 'build', 'coverage'],
): AnalysisReport {
  const uniqueFiles: SourceFile[] = [];
  const seen = new Set<string>();

  for (const file of files) {
    const norm = normalizeRepoPath(file.path);
    if (isExcluded(norm, excludePatterns) || seen.has(norm)) continue;
    seen.add(norm);
    uniqueFiles.push({ path: norm, content: file.content ?? '' });
  }

  const allPaths = new Set(uniqueFiles.map((f) => f.path));
  const modules: ModuleNode[] = [];
  const edges: DependencyEdge[] = [];
  const edgeKeys = new Set<string>();
  const allSymbols: SymbolItem[] = [];
  const adjacency = new Map<string, string[]>();
  const reverseAdj = new Map<string, string[]>();
  const langMap = new Map<string, { files: number; lines: number }>();

  for (const file of uniqueFiles) {
    const language = detectLanguage(file.path);
    const lines = file.content ? file.content.split(/\r?\n/).length : 0;
    const prevStat = langMap.get(language) ?? { files: 0, lines: 0 };
    langMap.set(language, { files: prevStat.files + 1, lines: prevStat.lines + lines });

    let parsed: { symbols: SymbolItem[]; imports: RawImport[] } = { symbols: [], imports: [] };
    if (language === 'TypeScript' || language === 'JavaScript') {
      parsed = parseTsJs(file.path, file.content);
    } else if (language === 'Python') {
      parsed = parsePython(file.path, file.content);
    } else if (language === 'Go') {
      parsed = parseGo(file.path, file.content);
    }

    const complexity = computeComplexity(file.content, language);
    const internalDeps: string[] = [];
    const externalImports: string[] = [];

    for (const imp of parsed.imports) {
      const resolved = resolveImportTarget(file.path, imp.raw, language, allPaths, imp.level);
      if (resolved && resolved !== file.path) {
        if (!internalDeps.includes(resolved)) {
          internalDeps.push(resolved);
        }
        const edgeKey = `${file.path}->${resolved}`;
        if (!edgeKeys.has(edgeKey)) {
          edgeKeys.add(edgeKey);
          edges.push({
            source: file.path,
            target: resolved,
            rawImport: imp.raw,
            line: imp.line,
          });
          const outList = adjacency.get(file.path) ?? [];
          outList.push(resolved);
          adjacency.set(file.path, outList);

          const inList = reverseAdj.get(resolved) ?? [];
          inList.push(file.path);
          reverseAdj.set(resolved, inList);
        }
      } else if (imp.raw && !externalImports.includes(imp.raw)) {
        externalImports.push(imp.raw);
      }
    }

    allSymbols.push(...parsed.symbols);
    modules.push({
      path: file.path,
      name: getFileName(file.path),
      directory: getDirName(file.path) || '根目录',
      language,
      lines,
      complexity,
      symbols: parsed.symbols,
      dependencies: internalDeps,
      externalImports,
      dependents: [],
      content: file.content,
    });
  }

  for (const mod of modules) {
    mod.dependents = [...(reverseAdj.get(mod.path) ?? [])].sort();
  }

  const totalLines = modules.reduce((acc, m) => acc + m.lines, 0);
  const safeTotal = Math.max(1, totalLines);
  const languages: LanguageStat[] = Array.from(langMap.entries())
    .map(([language, stat]) => ({
      language,
      files: stat.files,
      lines: stat.lines,
      percentage: Math.round((stat.lines * 1000) / safeTotal) / 10,
    }))
    .sort((a, b) => b.lines - a.lines || a.language.localeCompare(b.language));

  const entryPoints: string[] = [];
  for (const mod of modules) {
    const lower = mod.name.toLowerCase();
    if (ENTRY_BASENAMES.has(lower) || (mod.dependents.length === 0 && mod.dependencies.length > 0)) {
      entryPoints.push(mod.path);
    }
  }
  if (entryPoints.length === 0 && modules.length > 0) {
    entryPoints.push(modules[0].path);
  }

  const hotspots: ComplexityHotspot[] = [...modules]
    .sort((a, b) => b.complexity - a.complexity || b.lines - a.lines)
    .slice(0, 8)
    .map((m) => ({
      path: m.path,
      language: m.language,
      complexity: m.complexity,
      lines: m.lines,
      symbolCount: m.symbols.length,
    }));

  const directoryTree = buildDirectoryTree(modules);
  const mermaidDiagram = buildMermaidDiagram(modules, edges);
  const callChains = traceCallChains(entryPoints, adjacency);

  const partialReport: Omit<AnalysisReport, 'wikiMarkdown'> = {
    projectName,
    generatedAt: new Date().toISOString(),
    summary: {
      fileCount: modules.length,
      totalLines,
      symbolCount: allSymbols.length,
      edgeCount: edges.length,
      entryPointCount: entryPoints.length,
      maxComplexity: hotspots[0]?.complexity ?? 1,
    },
    languages,
    directoryTree,
    entryPoints,
    hotspots,
    modules,
    edges,
    symbols: allSymbols,
    callChains,
    mermaidDiagram,
  };

  const wikiMarkdown = buildWikiMarkdown(partialReport);

  return {
    ...partialReport,
    wikiMarkdown,
  };
}
