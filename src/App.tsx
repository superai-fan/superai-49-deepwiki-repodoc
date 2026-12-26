import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Code2,
  Download,
  FileJson,
  FilePlus2,
  FolderOpen,
  GitFork,
  MessageSquareText,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  type ActiveTab,
  type AppSettings,
  type QAEntry,
  type SourceFile,
  type WikiChapterId,
} from './types';
import { analyzeCodebase } from './engine/analyzer';
import { answerRepoQuestion } from './engine/qaEngine';
import { SAMPLE_PROJECT_FILES, SAMPLE_PROJECT_NAME } from './data/sampleProject';
import { downloadTextFile, readDroppedItems, readFileList } from './utils/fileLoader';
import { EmptyState } from './components/EmptyState';
import { DirectoryTree } from './components/DirectoryTree';
import { WikiReader } from './components/WikiReader';
import { DependencyGraph } from './components/DependencyGraph';
import { CodeInspector } from './components/CodeInspector';
import { QAPanel } from './components/QAPanel';
import { PasteCodeModal } from './components/PasteCodeModal';
import { SettingsModal } from './components/SettingsModal';

const TABS: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
  { id: 'wiki', label: '全景手册', icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: 'graph', label: '调用拓扑图', icon: <GitFork className="h-3.5 w-3.5" /> },
  { id: 'code', label: '源码审阅', icon: <Code2 className="h-3.5 w-3.5" /> },
  { id: 'qa', label: '代码问答', icon: <MessageSquareText className="h-3.5 w-3.5" /> },
];

export default function App() {
  const [projectName, setProjectName] = useState<string>('');
  const [sourceFiles, setSourceFiles] = useState<SourceFile[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>('wiki');
  const [wikiChapter, setWikiChapter] = useState<WikiChapterId>('overview');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [highlightLine, setHighlightLine] = useState<number | null>(null);
  const [treeQuery, setTreeQuery] = useState<string>('');
  const [qaHistory, setQaHistory] = useState<QAEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [notice, setNotice] = useState<string>('');

  const folderInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const excludeList = useMemo(
    () =>
      settings.excludePatterns
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [settings.excludePatterns],
  );

  const report = useMemo(() => {
    if (sourceFiles.length === 0) return null;
    return analyzeCodebase(sourceFiles, projectName || '本地代码项目', excludeList);
  }, [sourceFiles, projectName, excludeList]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((cur) => (cur === msg ? '' : cur));
    }, 2800);
  };

  const applyImportedFiles = (files: SourceFile[], name: string, merge = false) => {
    if (files.length === 0) {
      showNotice('未识别到可解析的文本源码文件');
      return;
    }
    setSourceFiles((prev) => {
      if (!merge) return files;
      const map = new Map<string, SourceFile>();
      for (const item of prev) map.set(item.path, item);
      for (const item of files) map.set(item.path, item);
      return Array.from(map.values());
    });
    if (!merge || !projectName) {
      setProjectName(name);
    }
    setSelectedFile(files[0].path);
    setHighlightLine(1);
    if (!merge) {
      setQaHistory([]);
      setActiveTab('wiki');
      setWikiChapter('overview');
    }
    showNotice(`已成功载入 ${files.length} 个源码文件并完成解构`);
  };

  const handleLoadSample = () => {
    applyImportedFiles(SAMPLE_PROJECT_FILES, SAMPLE_PROJECT_NAME, false);
  };

  const handleFolderChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const { files, inferredName } = await readFileList(e.target.files);
    applyImportedFiles(files, inferredName, false);
    e.target.value = '';
  };

  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const { files, inferredName } = await readFileList(e.target.files);
    applyImportedFiles(files, inferredName, sourceFiles.length > 0);
    e.target.value = '';
  };

  const handleDropDataTransfer = async (dt: DataTransfer) => {
    const { files, inferredName } = await readDroppedItems(dt);
    applyImportedFiles(files, inferredName, false);
  };

  const handlePasteSubmit = (file: SourceFile) => {
    applyImportedFiles([file], projectName || '自定义粘贴项目', sourceFiles.length > 0);
  };

  const handleResetWorkspace = () => {
    setSourceFiles([]);
    setProjectName('');
    setSelectedFile(null);
    setHighlightLine(null);
    setQaHistory([]);
    setTreeQuery('');
    setExportMenuOpen(false);
  };

  const handleOpenCode = (filePath: string, line = 1) => {
    setSelectedFile(filePath);
    setHighlightLine(line);
    setActiveTab('code');
  };

  const handleInspectGraph = (filePath: string) => {
    setSelectedFile(filePath);
    setActiveTab('graph');
  };

  const handleAskQuestion = (question: string) => {
    if (!report) return;
    const entry = answerRepoQuestion(report, question);
    setQaHistory((prev) => [entry, ...prev]);
  };

  const handleExportMarkdown = () => {
    if (!report) return;
    downloadTextFile(`${report.projectName}-架构全景手册.md`, report.wikiMarkdown, 'text/markdown');
    setExportMenuOpen(false);
    showNotice('已导出完整 Markdown 架构手册');
  };

  const handleExportMermaid = () => {
    if (!report) return;
    downloadTextFile(`${report.projectName}-模块调用图.mmd`, report.mermaidDiagram, 'text/plain');
    setExportMenuOpen(false);
    showNotice('已导出 Mermaid 调用关系图脚本');
  };

  const handleExportJson = () => {
    if (!report) return;
    const exportPayload = {
      projectName: report.projectName,
      generatedAt: report.generatedAt,
      summary: report.summary,
      languages: report.languages,
      entryPoints: report.entryPoints,
      hotspots: report.hotspots,
      edges: report.edges,
      symbols: report.symbols,
      callChains: report.callChains,
    };
    downloadTextFile(
      `${report.projectName}-代码解构报告.json`,
      JSON.stringify(exportPayload, null, 2),
      'application/json',
    );
    setExportMenuOpen(false);
    showNotice('已导出结构化分析报告 (.json)');
  };

  const activeModule = useMemo(() => {
    if (!report) return null;
    return report.modules.find((m) => m.path === selectedFile) ?? report.modules[0] ?? null;
  }, [report, selectedFile]);

  const filteredModules = useMemo(() => {
    if (!report || !treeQuery.trim()) return [];
    const q = treeQuery.trim().toLowerCase();
    return report.modules.filter((m) => m.path.toLowerCase().includes(q));
  }, [report, treeQuery]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white text-[#0F172A]">
      {/* Hidden native inputs for folder and multi-file import */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFolderChange}
        {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".ts,.tsx,.js,.jsx,.mjs,.py,.go,.json,.css,.html,.md,.sql,.yaml,.yml,.txt"
        className="hidden"
        onChange={handleFilesChange}
      />

      {/* Top Command Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white px-4">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="./superai-icon.svg"
            alt="SuperAI 代码解构师"
            className="h-8 w-8 shrink-0 rounded-lg border border-[#E5E7EB]"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold tracking-tight text-[#0F172A]">
                SuperAI 代码解构师
              </span>
              {report && (
                <span className="hidden items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] font-medium text-[#475569] sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                  {report.projectName}
                </span>
              )}
            </div>
            <div className="hidden text-[11px] text-[#94A3B8] md:block">
              架构全景文档与模块调用图工作台
            </div>
          </div>
        </div>

        {report && (
          <nav className="flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        <div className="flex shrink-0 items-center gap-2">
          {!report ? (
            <button
              type="button"
              onClick={handleLoadSample}
              className="hidden items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#0F172A] sm:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5" />
              载入示例项目源码
            </button>
          ) : (
            <>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E293B]"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出成果
                </button>
                {exportMenuOpen && (
                  <div className="absolute right-0 top-10 z-30 w-52 rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-lg">
                    <button
                      type="button"
                      onClick={handleExportMarkdown}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[#0F172A] hover:bg-[#F9FAFB]"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[#475569]" />
                      导出架构手册 (.md)
                    </button>
                    <button
                      type="button"
                      onClick={handleExportMermaid}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[#0F172A] hover:bg-[#F9FAFB]"
                    >
                      <GitFork className="h-3.5 w-3.5 text-[#475569]" />
                      导出调用拓扑图 (.mmd)
                    </button>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[#0F172A] hover:bg-[#F9FAFB]"
                    >
                      <FileJson className="h-3.5 w-3.5 text-[#475569]" />
                      导出分析报告 (.json)
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleResetWorkspace}
                title="清空当前项目"
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:border-[#0F172A] hover:text-[#0F172A]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden md:inline">关闭项目</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="打开工作台设置"
            title="工作台设置"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:border-[#0F172A] hover:text-[#0F172A]"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">设置</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {!report ? (
        <EmptyState
          onLoadSample={handleLoadSample}
          onTriggerFolderPick={() => folderInputRef.current?.click()}
          onTriggerFilePick={() => fileInputRef.current?.click()}
          onOpenPasteModal={() => setPasteOpen(true)}
          onDropDataTransfer={handleDropDataTransfer}
        />
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Sidebar */}
          <aside className="flex w-64 shrink-0 flex-col border-r border-[#E5E7EB] bg-[#F9FAFB] lg:w-72">
            <div className="border-b border-[#E5E7EB] p-3">
              <div className="grid grid-cols-3 gap-1.5">
                <div className="rounded-lg border border-[#E5E7EB] bg-white p-2 text-center">
                  <div className="font-mono text-xs font-semibold text-[#0F172A]">
                    {report.summary.fileCount}
                  </div>
                  <div className="text-[10px] text-[#94A3B8]">文件</div>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] bg-white p-2 text-center">
                  <div className="font-mono text-xs font-semibold text-[#0F172A]">
                    {report.summary.edgeCount}
                  </div>
                  <div className="text-[10px] text-[#94A3B8]">依赖边</div>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] bg-white p-2 text-center">
                  <div className="font-mono text-xs font-semibold text-[#0F172A]">
                    {report.summary.symbolCount}
                  </div>
                  <div className="text-[10px] text-[#94A3B8]">符号</div>
                </div>
              </div>

              <div className="relative mt-2.5">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#94A3B8]" />
                <input
                  type="text"
                  value={treeQuery}
                  onChange={(e) => setTreeQuery(e.target.value)}
                  placeholder="快速定位文件名..."
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white py-1.5 pl-8 pr-2.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5">
              {treeQuery.trim() ? (
                <div className="space-y-1">
                  {filteredModules.map((m) => (
                    <button
                      key={m.path}
                      type="button"
                      onClick={() => handleOpenCode(m.path, 1)}
                      className={`flex w-full flex-col rounded-md px-2.5 py-1.5 text-left text-xs ${
                        selectedFile === m.path
                          ? 'bg-[#0F172A] text-white'
                          : 'text-[#0F172A] hover:bg-[#E5E7EB]/60'
                      }`}
                    >
                      <span className="truncate font-medium">{m.name}</span>
                      <span
                        className={`truncate font-mono text-[10px] ${
                          selectedFile === m.path ? 'text-white/75' : 'text-[#94A3B8]'
                        }`}
                      >
                        {m.path}
                      </span>
                    </button>
                  ))}
                  {filteredModules.length === 0 && (
                    <p className="px-2 py-4 text-center text-xs text-[#94A3B8]">
                      未找到匹配的源码文件
                    </p>
                  )}
                </div>
              ) : (
                <DirectoryTree
                  root={report.directoryTree}
                  selectedFile={selectedFile}
                  entryPoints={report.entryPoints}
                  onSelectFile={(path) => {
                    setSelectedFile(path);
                    setHighlightLine(1);
                    if (activeTab === 'wiki' || activeTab === 'qa') {
                      setActiveTab('code');
                    }
                  }}
                />
              )}
            </div>

            <div className="flex items-center gap-1.5 border-t border-[#E5E7EB] p-2.5">
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#0F172A]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                换项目
              </button>
              <button
                type="button"
                onClick={() => setPasteOpen(true)}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#0F172A]"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                追加源码
              </button>
            </div>
          </aside>

          {/* Main Workspace Stage */}
          <main className="min-w-0 flex-1 overflow-hidden bg-white">
            {activeTab === 'wiki' && (
              <WikiReader
                report={report}
                activeChapter={wikiChapter}
                onChangeChapter={setWikiChapter}
                onOpenCode={handleOpenCode}
                onInspectGraph={handleInspectGraph}
              />
            )}

            {activeTab === 'graph' && (
              <DependencyGraph
                report={report}
                selectedFile={selectedFile}
                onSelectFile={(path) => setSelectedFile(path)}
                onOpenCode={handleOpenCode}
              />
            )}

            {activeTab === 'code' && (
              <CodeInspector
                module={activeModule}
                highlightLine={highlightLine}
                onSelectLine={(line) => setHighlightLine(line)}
                onSelectFile={(path) => handleOpenCode(path, 1)}
                onInspectGraph={handleInspectGraph}
              />
            )}

            {activeTab === 'qa' && (
              <QAPanel
                report={report}
                history={qaHistory}
                onAsk={handleAskQuestion}
                onJumpToCitation={(file, line) => handleOpenCode(file, line)}
              />
            )}
          </main>
        </div>
      )}

      {/* Subtle status toast */}
      {notice && (
        <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-xl border border-[#16A34A]/40 bg-white px-4 py-2.5 text-xs font-medium text-[#0F172A] shadow-lg">
          <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
          <span>{notice}</span>
        </div>
      )}

      <PasteCodeModal
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        onSubmitFile={handlePasteSubmit}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={(next) => {
          setSettings(next);
          showNotice('工作台配置已更新');
        }}
      />
    </div>
  );
}
