import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { SourceFile } from '../types';

interface PasteCodeModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitFile: (file: SourceFile) => void;
}

export const PasteCodeModal: React.FC<PasteCodeModalProps> = ({
  open,
  onClose,
  onSubmitFile,
}) => {
  const [filePath, setFilePath] = useState('src/service.ts');
  const [content, setContent] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!filePath.trim()) {
      setError('请填写文件路径（含后缀，例如 src/order.ts 或 app/main.py）');
      return;
    }
    if (!content.trim()) {
      setError('请粘贴要解构的源代码内容');
      return;
    }
    onSubmitFile({ path: filePath.trim(), content });
    setContent('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="粘贴源码文件"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[#E5E7EB] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">粘贴源码文件加入解构</h3>
            <p className="text-xs text-[#475569]">
              支持 TypeScript、JavaScript、Python、Go 源码，提交后立即重新计算调用拓扑与文档
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭粘贴源码窗口"
            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F9FAFB] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              项目内相对路径
            </label>
            <input
              type="text"
              value={filePath}
              onChange={(e) => setFilePath(e.target.value)}
              placeholder="例如：src/services/order.ts 或 backend/main.py"
              className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              源代码内容
            </label>
            <textarea
              rows={10}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="在此粘贴模块源代码..."
              className="w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3 font-mono text-xs leading-5 text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-4">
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
              加入并开始解构
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
