import React, { useState } from 'react';
import {
  FileCode2,
  FolderOpen,
  GitFork,
  BookOpen,
  MessageSquareText,
  Sparkles,
  Upload,
  FilePlus2,
} from 'lucide-react';

interface EmptyStateProps {
  onLoadSample: () => void;
  onTriggerFolderPick: () => void;
  onTriggerFilePick: () => void;
  onOpenPasteModal: () => void;
  onDropDataTransfer: (dt: DataTransfer) => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  onLoadSample,
  onTriggerFolderPick,
  onTriggerFilePick,
  onOpenPasteModal,
  onDropDataTransfer,
}) => {
  const [dragging, setDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!dragging) setDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer) {
      onDropDataTransfer(e.dataTransfer);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-white px-6 py-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1 text-xs font-medium text-[#475569]">
            <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
            本地离线静态解构 · 源码无需上传云端
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            将任意代码仓库一键转化为全景架构手册与调用拓扑图
          </h1>
          <p className="mx-auto mt-2.5 max-w-2xl text-sm leading-6 text-[#475569]">
            支持拖入本地项目文件夹或核心源码文件，自动识别多语言目录结构、提取模块间调用依赖、
            梳理核心符号与复杂度热点，并即时生成结构化中文架构文档与交互式代码问答。
          </p>
        </div>

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          data-testid="repo-dropzone"
          className={`rounded-2xl border-2 border-dashed p-10 text-center transition-colors ${
            dragging
              ? 'border-[#0F172A] bg-[#F9FAFB]'
              : 'border-[#E5E7EB] bg-[#F9FAFB]/60 hover:border-[#94A3B8]'
          }`}
        >
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#0F172A]">
            <Upload className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            将项目文件夹或源码文件拖放到此处
          </h2>
          <p className="mt-1.5 text-xs text-[#475569]">
            支持 TypeScript、JavaScript、Python、Go 等主流源码文件，自动跳过依赖与构建产物目录
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onTriggerFolderPick}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#1E293B]"
            >
              <FolderOpen className="h-4 w-4" />
              选择本地项目文件夹
            </button>

            <button
              type="button"
              onClick={onTriggerFilePick}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] transition hover:bg-[#F9FAFB]"
            >
              <FileCode2 className="h-4 w-4 text-[#475569]" />
              导入多个源码文件
            </button>

            <button
              type="button"
              onClick={onOpenPasteModal}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] transition hover:bg-[#F9FAFB]"
            >
              <FilePlus2 className="h-4 w-4 text-[#475569]" />
              粘贴源码片段
            </button>
          </div>

          <div className="mt-6 border-t border-[#E5E7EB] pt-5">
            <p className="mb-3 text-xs text-[#94A3B8]">
              手头暂时没有现成项目？可直接体验多语言完整工程解构效果
            </p>
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-2 rounded-lg border border-[#0F172A] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] transition hover:bg-[#0F172A] hover:text-white"
            >
              <Sparkles className="h-4 w-4" />
              载入示例项目源码
            </button>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <GitFork className="h-4 w-4 text-[#475569]" />
              交互式模块调用拓扑图
            </div>
            <p className="text-xs leading-5 text-[#475569]">
              自动解析模块间引入关系，点击任意文件节点即刻高亮上下游调用链路并直达源码定义。
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <BookOpen className="h-4 w-4 text-[#475569]" />
              四维架构全景手册
            </div>
            <p className="text-xs leading-5 text-[#475569]">
              自动生成系统架构总览、核心模块手册、关键数据流与新人 30 分钟上手指南，支持一键导出。
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <MessageSquareText className="h-4 w-4 text-[#475569]" />
              离线源码定位问答
            </div>
            <p className="text-xs leading-5 text-[#475569]">
              围绕入口文件、符号定义、依赖上下游与复杂度热点直接提问，附带精确代码行跳转引用。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
