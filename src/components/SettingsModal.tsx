import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, X } from 'lucide-react';
import type { AppSettings } from '../types';
import { checkLocalServiceHealth } from '../api/bridgeClient';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: AppSettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [statusOk, setStatusOk] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setDraft(settings);
    setStatusMsg('');
    setStatusOk(null);
  }, [settings, open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleTestConnection = async () => {
    setChecking(true);
    const res = await checkLocalServiceHealth(draft.localServiceUrl);
    setStatusOk(res.ok);
    setStatusMsg(res.message);
    setChecking(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="工作台设置"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">工作台与扩展服务设置</h3>
            <p className="text-xs text-[#475569]">
              所有连接凭据默认留空，核心代码解构与文档生成无需联网即可离线运行
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置窗口"
            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F9FAFB] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label htmlFor="setting-local-service" className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              本地分析服务地址（可选）
            </label>
            <div className="flex gap-2">
              <input
                id="setting-local-service"
                type="text"
                value={draft.localServiceUrl}
                onChange={(e) => setDraft({ ...draft, localServiceUrl: e.target.value })}
                placeholder="http://127.0.0.1:11434/v1"
                className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={checking}
                className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs font-medium text-[#0F172A] hover:border-[#0F172A] disabled:opacity-50"
              >
                {checking ? '检测中...' : '测试连接'}
              </button>
            </div>
            {statusMsg && (
              <div
                className={`mt-1.5 flex items-center gap-1.5 text-xs ${
                  statusOk ? 'text-[#16A34A]' : 'text-[#475569]'
                }`}
              >
                {statusOk && <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>{statusMsg}</span>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="setting-model-url" className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              智能增强接口地址（可选）
            </label>
            <input
              id="setting-model-url"
              type="text"
              value={draft.modelBaseUrl}
              onChange={(e) => setDraft({ ...draft, modelBaseUrl: e.target.value })}
              placeholder="https://api.example.com/v1"
              className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="setting-model-key" className="mb-1.5 block text-xs font-medium text-[#0F172A]">
                访问密钥
              </label>
              <input
                id="setting-model-key"
                type="password"
                autoComplete="off"
                value={draft.modelApiKey}
                onChange={(e) => setDraft({ ...draft, modelApiKey: e.target.value })}
                placeholder="默认留空，仅保存在当前会话"
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="setting-model-name" className="mb-1.5 block text-xs font-medium text-[#0F172A]">
                模型名称
              </label>
              <input
                id="setting-model-name"
                type="text"
                value={draft.modelName}
                onChange={(e) => setDraft({ ...draft, modelName: e.target.value })}
                placeholder="可选填自定义模型名称"
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="setting-excludes" className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              忽略扫描的目录或扩展名（逗号分隔）
            </label>
            <input
              id="setting-excludes"
              type="text"
              value={draft.excludePatterns}
              onChange={(e) => setDraft({ ...draft, excludePatterns: e.target.value })}
              placeholder="node_modules, dist, build, coverage"
              className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-[11px] leading-5 text-[#475569]">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-[#0F172A]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
              开源协议与隐私说明
            </div>
            基于 MIT 协议的 DeepWiki-Open 架构理念打造（Copyright 2024 Sheing Ng / AsyncFuncAI），
            由 SuperAI 桌面工作室进行纯离线静态分析引擎与极简桌面体验重构。
          </div>

          <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-4">
            <span className="text-[11px] text-[#94A3B8]">按 Esc 键可随时关闭窗口</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B]"
              >
                保存设置
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
