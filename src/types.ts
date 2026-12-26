export interface SourceFile {
  path: string;
  content: string;
}

export type SymbolKind = 'class' | 'function' | 'interface' | 'type' | 'const';

export interface SymbolItem {
  name: string;
  kind: SymbolKind;
  line: number;
  exported: boolean;
  detail: string;
  file: string;
}

export interface ModuleNode {
  path: string;
  name: string;
  directory: string;
  language: string;
  lines: number;
  complexity: number;
  symbols: SymbolItem[];
  dependencies: string[];
  externalImports: string[];
  dependents: string[];
  content: string;
}

export interface DependencyEdge {
  source: string;
  target: string;
  rawImport: string;
  line: number;
}

export interface LanguageStat {
  language: string;
  files: number;
  lines: number;
  percentage: number;
}

export interface DirectoryNode {
  name: string;
  path: string;
  type: 'dir' | 'file';
  children?: DirectoryNode[];
  language?: string;
  lines?: number;
  complexity?: number;
}

export interface ComplexityHotspot {
  path: string;
  language: string;
  complexity: number;
  lines: number;
  symbolCount: number;
}

export interface AnalysisSummary {
  fileCount: number;
  totalLines: number;
  symbolCount: number;
  edgeCount: number;
  entryPointCount: number;
  maxComplexity: number;
}

export interface AnalysisReport {
  projectName: string;
  generatedAt: string;
  summary: AnalysisSummary;
  languages: LanguageStat[];
  directoryTree: DirectoryNode;
  entryPoints: string[];
  hotspots: ComplexityHotspot[];
  modules: ModuleNode[];
  edges: DependencyEdge[];
  symbols: SymbolItem[];
  callChains: string[][];
  mermaidDiagram: string;
  wikiMarkdown: string;
}

export type ActiveTab = 'wiki' | 'graph' | 'code' | 'qa';

export type WikiChapterId = 'overview' | 'modules' | 'dataflow' | 'onboarding';

export interface QACitation {
  file: string;
  line: number;
  snippet: string;
  reason: string;
}

export interface QAEntry {
  id: string;
  question: string;
  answer: string;
  citations: QACitation[];
  timestamp: string;
}

export interface AppSettings {
  localServiceUrl: string;
  modelBaseUrl: string;
  modelApiKey: string;
  modelName: string;
  excludePatterns: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  localServiceUrl: '',
  modelBaseUrl: '',
  modelApiKey: '',
  modelName: '',
  excludePatterns: 'node_modules, dist, build, coverage',
};
