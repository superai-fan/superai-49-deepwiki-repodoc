import React, { useState } from 'react';
import { ArrowUpRight, Search, Send } from 'lucide-react';
import type { AnalysisReport, QAEntry } from '../types';

interface QAPanelProps {
  report: AnalysisReport;
  history: QAEntry[];
  onAsk: (question: string) => void;
  onJumpToCitation: (file: string, line: number) => void;
}

export const QAPanel: React.FC<QAPanelProps> = ({
  report,
  history,
  onAsk,
  onJumpToCitation,
}) => {
  const [input, setInput] = useState('');

  const topSymbol = report.symbols[0]?.name;
  const quickQuestions = [
    '系统入口文件在哪里？',
    '哪些模块复杂度最高？',
    topSymbol ? `${topSymbol} 在哪个文件定义？` : '核心模块有哪些？',
    report.modules[0] ? `${report.modules[0].name} 的上下游依赖是什么？` : '模块依赖关系是什么？',
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q) return;
    onAsk(q);
    setInput('');
  };

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="border-b border-[#E5E7EB] px-5 py-3">
        <h2 className="text-sm font-semibold text-[#0F172A]">离线源码问答与精准定位</h2>
        <p className="text-xs text-[#475569]">
          按符号名、文件名、依赖关系或关键词即时检索，所有结论均附带源码行引用
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="flex flex-wrap gap-2">
            {quickQuestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onAsk(q)}
                className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-xs text-[#475569] transition hover:border-[#0F172A] hover:text-[#0F172A]"
              >
                {q}
              </button>
            ))}
          </div>

          {history.length === 0 ? (
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-8 text-center">
              <Search className="mx-auto h-6 w-6 text-[#94A3B8]" />
              <div className="mt-2 text-sm font-medium text-[#0F172A]">
                输入任意代码问题，立即定位实现细节
              </div>
              <p className="mt-1 text-xs text-[#475569]">
                点击上方推荐问题，或直接输入函数名、类名、模块名与业务关键词进行检索
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-[#0F172A]">{entry.question}</div>
                    <span className="font-mono text-[11px] text-[#94A3B8]">{entry.timestamp}</span>
                  </div>
                  <p className="mt-2.5 whitespace-pre-line text-sm leading-6 text-[#475569]">
                    {entry.answer}
                  </p>
                  {entry.citations.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-[#E5E7EB] pt-3">
                      <div className="text-[11px] font-medium text-[#94A3B8]">
                        源码引用定位（点击跳转）
                      </div>
                      {entry.citations.map((c) => (
                        <button
                          key={`${c.file}:${c.line}`}
                          type="button"
                          onClick={() => onJumpToCitation(c.file, c.line)}
                          className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-left transition hover:border-[#0F172A]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-[#0F172A]">
                                {c.file}:{c.line}
                              </span>
                              <span className="text-[11px] text-[#475569]">{c.reason}</span>
                            </div>
                            <div className="mt-0.5 truncate font-mono text-[11px] text-[#94A3B8]">
                              {c.snippet}
                            </div>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#475569]" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-[#E5E7EB] bg-[#F9FAFB] px-5 py-3"
      >
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="输入符号名称、模块名或架构问题，例如：哪个文件负责风控校验？"
            className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E293B]"
          >
            <Send className="h-3.5 w-3.5" />
            检索解答
          </button>
        </div>
      </form>
    </div>
  );
};
