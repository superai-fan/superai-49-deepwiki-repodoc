import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  Copy,
  Flame,
  GitBranch,
  Layers,
} from 'lucide-react';
import type { AnalysisReport, WikiChapterId } from '../types';
import { computeOnboardingReadingOrder, inferModuleRole } from '../engine/wikiGenerator';

interface WikiReaderProps {
  report: AnalysisReport;
  activeChapter: WikiChapterId;
  onChangeChapter: (chapter: WikiChapterId) => void;
  onOpenCode: (filePath: string, line?: number) => void;
  onInspectGraph: (filePath: string) => void;
}

const CHAPTERS: Array<{ id: WikiChapterId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: '系统架构总览', icon: <Layers className="h-3.5 w-3.5" /> },
  { id: 'modules', label: '核心模块手册', icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: 'dataflow', label: '关键数据流', icon: <GitBranch className="h-3.5 w-3.5" /> },
  { id: 'onboarding', label: '新人 30 分钟上手指南', icon: <Compass className="h-3.5 w-3.5" /> },
];

export const WikiReader: React.FC<WikiReaderProps> = ({
  report,
  activeChapter,
  onChangeChapter,
  onOpenCode,
  onInspectGraph,
}) => {
  const [copiedMermaid, setCopiedMermaid] = useState(false);

  const handleCopyMermaid = async () => {
    try {
      await navigator.clipboard.writeText(report.mermaidDiagram);
      setCopiedMermaid(true);
      setTimeout(() => setCopiedMermaid(false), 1800);
    } catch {
      setCopiedMermaid(false);
    }
  };

  const readingOrder = computeOnboardingReadingOrder(report);

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-5 py-2.5">
        {CHAPTERS.map((chap) => {
          const active = chap.id === activeChapter;
          return (
            <button
              key={chap.id}
              type="button"
              onClick={() => onChangeChapter(chap.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-[#E5E7EB] bg-white text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {chap.icon}
              {chap.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-4xl space-y-6">
          {activeChapter === 'overview' && (
            <>
              <div>
                <div className="text-xs font-medium text-[#94A3B8]">结构化全景架构手册</div>
                <h2 className="mt-1 text-xl font-semibold text-[#0F172A]">
                  {report.projectName} — 系统架构总览
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#475569]">
                  本次离线静态解析共扫描 <strong className="text-[#0F172A]">{report.summary.fileCount}</strong>{' '}
                  个源码文件、累计 <strong className="text-[#0F172A]">{report.summary.totalLines}</strong>{' '}
                  行代码，提取 <strong className="text-[#0F172A]">{report.summary.symbolCount}</strong>{' '}
                  个关键符号并识别出 <strong className="text-[#0F172A]">{report.summary.edgeCount}</strong>{' '}
                  条内部模块依赖关系。
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                  <div className="text-xs text-[#475569]">源码文件数</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[#0F172A]">
                    {report.summary.fileCount}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                  <div className="text-xs text-[#475569]">有效代码行</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[#0F172A]">
                    {report.summary.totalLines}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                  <div className="text-xs text-[#475569]">模块依赖边</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[#0F172A]">
                    {report.summary.edgeCount}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                  <div className="text-xs text-[#475569]">导出与核心符号</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[#0F172A]">
                    {report.summary.symbolCount}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#0F172A]">语言占比构成</h3>
                <div className="mt-3 space-y-3">
                  {report.languages.map((lang) => (
                    <div key={lang.language}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-[#0F172A]">{lang.language}</span>
                        <span className="font-mono text-[#475569]">
                          {lang.files} 个文件 · {lang.lines} 行 · {lang.percentage}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                        <div
                          className="h-full rounded-full bg-[#0F172A]"
                          style={{ width: `${Math.max(4, lang.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#0F172A]">系统入口文件识别</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {report.entryPoints.map((ep) => (
                    <button
                      key={ep}
                      type="button"
                      onClick={() => onOpenCode(ep, 1)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#16A34A]/40 bg-[#16A34A]/5 px-3 py-1.5 font-mono text-xs font-medium text-[#0F172A] hover:border-[#0F172A]"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                      {ep}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Mermaid 架构关系源码</h3>
                  <button
                    type="button"
                    onClick={handleCopyMermaid}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1 text-xs text-[#475569] hover:text-[#0F172A]"
                  >
                    {copiedMermaid ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        复制图表脚本
                      </>
                    )}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 font-mono text-xs leading-5 text-[#0F172A]">
                  {report.mermaidDiagram}
                </pre>
              </div>
            </>
          )}

          {activeChapter === 'modules' && (
            <>
              <div>
                <h2 className="text-xl font-semibold text-[#0F172A]">核心模块手册</h2>
                <p className="mt-1.5 text-sm text-[#475569]">
                  逐文件拆解职责定位、导出符号清单与依赖边界，点击任意符号即可定位至具体代码行。
                </p>
              </div>

              <div className="space-y-4">
                {report.modules.map((mod) => (
                  <div
                    key={mod.path}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-5 transition hover:border-[#94A3B8]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-[#0F172A]">
                            {mod.path}
                          </span>
                          <span className="rounded border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] text-[#475569]">
                            {mod.language}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#475569]">
                          模块定位：{inferModuleRole(mod, report.entryPoints)} · {mod.lines} 行 · 复杂度指数{' '}
                          {mod.complexity}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectGraph(mod.path)}
                          className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#475569] hover:border-[#0F172A] hover:text-[#0F172A]"
                        >
                          查看调用图
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenCode(mod.path, 1)}
                          className="rounded-md bg-[#0F172A] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1E293B]"
                        >
                          阅读源码
                        </button>
                      </div>
                    </div>

                    {mod.symbols.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {mod.symbols.map((sym) => (
                          <button
                            key={`${sym.name}-${sym.line}`}
                            type="button"
                            onClick={() => onOpenCode(mod.path, sym.line)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-1 font-mono text-[11px] text-[#0F172A] hover:border-[#0F172A]"
                          >
                            <span>{sym.name}</span>
                            <span className="text-[#94A3B8]">L{sym.line}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#E5E7EB] pt-3 text-xs sm:grid-cols-2">
                      <div>
                        <span className="text-[#94A3B8]">下游依赖：</span>
                        <span className="font-mono text-[#475569]">
                          {mod.dependencies.length > 0 ? mod.dependencies.join('，') : '无内部依赖'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#94A3B8]">上游调用方：</span>
                        <span className="font-mono text-[#475569]">
                          {mod.dependents.length > 0 ? mod.dependents.join('，') : '无上游调用方'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeChapter === 'dataflow' && (
            <>
              <div>
                <h2 className="text-xl font-semibold text-[#0F172A]">关键数据流与调用链</h2>
                <p className="mt-1.5 text-sm text-[#475569]">
                  从识别出的系统入口出发，自动追踪模块间逐级调用链路，帮助快速理解请求或数据流转路径。
                </p>
              </div>

              <div className="space-y-3">
                {report.callChains.length > 0 ? (
                  report.callChains.map((chain, idx) => (
                    <div
                      key={`${chain.join('->')}-${idx}`}
                      className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4"
                    >
                      <div className="mb-2 text-xs font-semibold text-[#475569]">
                        主调用链路 #{idx + 1}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {chain.map((nodePath, stepIdx) => (
                          <React.Fragment key={`${nodePath}-${stepIdx}`}>
                            <button
                              type="button"
                              onClick={() => onOpenCode(nodePath, 1)}
                              className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-[#0F172A] hover:border-[#0F172A]"
                            >
                              {nodePath}
                            </button>
                            {stepIdx < chain.length - 1 && (
                              <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8]" />
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-6 text-center text-sm text-[#475569]">
                    当前源码文件之间暂无跨模块调用链。
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#0F172A]">完整依赖边清单（{report.edges.length}）</h3>
                <div className="mt-3 divide-y divide-[#E5E7EB]">
                  {report.edges.map((edge) => (
                    <div
                      key={`${edge.source}-${edge.target}-${edge.line}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2 font-mono">
                        <button
                          type="button"
                          onClick={() => onOpenCode(edge.source, edge.line)}
                          className="font-medium text-[#0F172A] hover:underline"
                        >
                          {edge.source}:{edge.line}
                        </button>
                        <ArrowRight className="h-3 w-3 text-[#94A3B8]" />
                        <button
                          type="button"
                          onClick={() => onOpenCode(edge.target, 1)}
                          className="text-[#475569] hover:text-[#0F172A] hover:underline"
                        >
                          {edge.target}
                        </button>
                      </div>
                      <span className="rounded bg-[#F9FAFB] px-2 py-0.5 font-mono text-[11px] text-[#94A3B8]">
                        {edge.rawImport}
                      </span>
                    </div>
                  ))}
                  {report.edges.length === 0 && (
                    <div className="py-4 text-xs text-[#94A3B8]">暂未检测到内部模块引入关系。</div>
                  )}
                </div>
              </div>
            </>
          )}

          {activeChapter === 'onboarding' && (
            <>
              <div>
                <h2 className="text-xl font-semibold text-[#0F172A]">新人入职 30 分钟上手指南</h2>
                <p className="mt-1.5 text-sm text-[#475569]">
                  按照“入口编排 → 核心服务 → 共享工具”的拓扑分层自动规划推荐阅读路径，并标注高复杂度热点。
                </p>
              </div>

              <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#0F172A]">推荐源码阅读顺序</h3>
                <ol className="mt-3 space-y-2.5">
                  {readingOrder.slice(0, 6).map((mod, idx) => (
                    <li
                      key={mod.path}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5"
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0F172A] font-mono text-xs font-semibold text-white">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-mono text-xs font-semibold text-[#0F172A]">
                            {mod.path}
                          </div>
                          <div className="mt-0.5 text-xs text-[#475569]">
                            {inferModuleRole(mod, report.entryPoints)} · {mod.lines} 行 ·{' '}
                            {mod.symbols.length} 个导出符号
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenCode(mod.path, 1)}
                        className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:border-[#0F172A]"
                      >
                        开始阅读
                      </button>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-[#0F172A]" />
                  <h3 className="text-sm font-semibold text-[#0F172A]">复杂度热点关注清单</h3>
                </div>
                <p className="mt-1 text-xs text-[#475569]">
                  分支判断密集的模块最容易藏匿边界条件，修改前建议优先走读其逻辑并补充回归验证。
                </p>
                <div className="mt-3 space-y-2">
                  {report.hotspots.slice(0, 5).map((hot) => (
                    <button
                      key={hot.path}
                      type="button"
                      onClick={() => onOpenCode(hot.path, 1)}
                      className="flex w-full items-center justify-between rounded-lg border border-[#E5E7EB] px-3.5 py-2.5 text-left transition hover:border-[#0F172A]"
                    >
                      <div>
                        <div className="font-mono text-xs font-semibold text-[#0F172A]">
                          {hot.path}
                        </div>
                        <div className="text-[11px] text-[#94A3B8]">
                          {hot.language} · {hot.lines} 行 · {hot.symbolCount} 个符号
                        </div>
                      </div>
                      <span className="rounded-full border border-[#0F172A] bg-[#0F172A] px-2.5 py-0.5 font-mono text-xs font-medium text-white">
                        复杂度 {hot.complexity}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
