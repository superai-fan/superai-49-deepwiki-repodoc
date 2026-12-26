import React from 'react';
import { ArrowRight, GitFork } from 'lucide-react';
import type { ModuleNode } from '../types';

interface CodeInspectorProps {
  module: ModuleNode | null;
  highlightLine: number | null;
  onSelectLine: (line: number) => void;
  onSelectFile: (filePath: string) => void;
  onInspectGraph: (filePath: string) => void;
}

export const CodeInspector: React.FC<CodeInspectorProps> = ({
  module,
  highlightLine,
  onSelectLine,
  onSelectFile,
  onInspectGraph,
}) => {
  if (!module) {
    return (
      <div className="flex h-full items-center justify-center bg-white text-sm text-[#94A3B8]">
        请在左侧目录树中选择一个源码文件进行审阅
      </div>
    );
  }

  const lines = module.content.split(/\r?\n/);

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-5 py-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-semibold text-[#0F172A]">{module.path}</span>
            <span className="rounded border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] text-[#475569]">
              {module.language}
            </span>
          </div>
          <div className="mt-0.5 text-xs text-[#94A3B8]">
            {module.lines} 行 · 复杂度指数 {module.complexity} · {module.symbols.length} 个核心符号
          </div>
        </div>
        <button
          type="button"
          onClick={() => onInspectGraph(module.path)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#0F172A]"
        >
          <GitFork className="h-3.5 w-3.5" />
          在拓扑图中高亮
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex-1 overflow-auto bg-white font-mono text-xs leading-6">
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((codeLine, idx) => {
                const lineNo = idx + 1;
                const isTarget = highlightLine === lineNo;
                return (
                  <tr
                    key={lineNo}
                    onClick={() => onSelectLine(lineNo)}
                    className={
                      isTarget
                        ? 'bg-[#16A34A]/10'
                        : 'hover:bg-[#F9FAFB]'
                    }
                  >
                    <td className="w-12 select-none border-r border-[#E5E7EB] bg-[#F9FAFB] px-3 text-right text-[11px] text-[#94A3B8]">
                      {lineNo}
                    </td>
                    <td className="whitespace-pre px-4 text-[#0F172A]">{codeLine || ' '}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="w-full shrink-0 overflow-y-auto border-t border-[#E5E7EB] bg-[#F9FAFB] p-4 lg:w-72 lg:border-l lg:border-t-0">
          <div className="text-xs font-semibold text-[#0F172A]">
            本文件符号大纲（{module.symbols.length}）
          </div>
          <div className="mt-2 space-y-1">
            {module.symbols.map((sym) => (
              <button
                key={`${sym.name}-${sym.line}`}
                type="button"
                onClick={() => onSelectLine(sym.line)}
                className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs ${
                  highlightLine === sym.line
                    ? 'border-[#0F172A] bg-[#0F172A] text-white'
                    : 'border-[#E5E7EB] bg-white text-[#0F172A] hover:border-[#0F172A]'
                }`}
              >
                <span className="truncate font-mono">{sym.name}</span>
                <span
                  className={`shrink-0 font-mono text-[11px] ${
                    highlightLine === sym.line ? 'text-white/80' : 'text-[#94A3B8]'
                  }`}
                >
                  L{sym.line}
                </span>
              </button>
            ))}
            {module.symbols.length === 0 && (
              <p className="text-xs text-[#94A3B8]">暂无导出符号</p>
            )}
          </div>

          <div className="mt-5 text-xs font-semibold text-[#0F172A]">
            依赖跳转（{module.dependencies.length}）
          </div>
          <div className="mt-2 space-y-1">
            {module.dependencies.map((dep) => (
              <button
                key={dep}
                type="button"
                onClick={() => onSelectFile(dep)}
                className="flex w-full items-center justify-between rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-left font-mono text-xs text-[#475569] hover:border-[#0F172A] hover:text-[#0F172A]"
              >
                <span className="truncate">{dep}</span>
                <ArrowRight className="h-3 w-3 shrink-0" />
              </button>
            ))}
            {module.dependencies.length === 0 && (
              <p className="text-xs text-[#94A3B8]">无内部依赖模块</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
