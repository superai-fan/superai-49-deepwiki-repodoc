import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FileCode2, Folder } from 'lucide-react';
import type { DirectoryNode } from '../types';

interface DirectoryTreeProps {
  root: DirectoryNode;
  selectedFile: string | null;
  entryPoints: string[];
  onSelectFile: (filePath: string) => void;
}

const TreeNodeItem: React.FC<{
  node: DirectoryNode;
  depth: number;
  selectedFile: string | null;
  entrySet: Set<string>;
  onSelectFile: (filePath: string) => void;
}> = ({ node, depth, selectedFile, entrySet, onSelectFile }) => {
  const [expanded, setExpanded] = useState(true);

  if (node.type === 'dir') {
    const children = node.children ?? [];
    if (node.path === '') {
      return (
        <div className="space-y-0.5">
          {children.map((child) => (
            <TreeNodeItem
              key={child.path}
              node={child}
              depth={0}
              selectedFile={selectedFile}
              entrySet={entrySet}
              onSelectFile={onSelectFile}
            />
          ))}
        </div>
      );
    }

    return (
      <div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          className="flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 text-left text-xs font-medium text-[#475569] hover:bg-[#E5E7EB]/60 hover:text-[#0F172A]"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
          )}
          <Folder className="h-3.5 w-3.5 shrink-0 text-[#475569]" />
          <span className="truncate">{node.name}</span>
        </button>
        {expanded && (
          <div className="space-y-0.5">
            {children.map((child) => (
              <TreeNodeItem
                key={child.path}
                node={child}
                depth={depth + 1}
                selectedFile={selectedFile}
                entrySet={entrySet}
                onSelectFile={onSelectFile}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isSelected = selectedFile === node.path;
  const isEntry = entrySet.has(node.path);

  return (
    <button
      type="button"
      onClick={() => onSelectFile(node.path)}
      style={{ paddingLeft: `${depth * 12 + 12}px` }}
      className={`group flex w-full items-center justify-between gap-2 rounded-md py-1.5 pr-2 text-left text-xs transition ${
        isSelected
          ? 'bg-[#0F172A] font-medium text-white'
          : 'text-[#0F172A] hover:bg-[#E5E7EB]/60'
      }`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <FileCode2
          className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-white' : 'text-[#94A3B8]'}`}
        />
        <span className="truncate">{node.name}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1">
        {isEntry && (
          <span
            className={`rounded px-1 py-0.5 text-[10px] font-medium ${
              isSelected
                ? 'bg-white/20 text-white'
                : 'border border-[#16A34A]/30 bg-[#16A34A]/10 text-[#16A34A]'
            }`}
          >
            入口
          </span>
        )}
        <span className={`font-mono text-[10px] ${isSelected ? 'text-white/75' : 'text-[#94A3B8]'}`}>
          {node.lines ?? 0}行
        </span>
      </span>
    </button>
  );
};

export const DirectoryTree: React.FC<DirectoryTreeProps> = ({
  root,
  selectedFile,
  entryPoints,
  onSelectFile,
}) => {
  const entrySet = new Set(entryPoints);
  return (
    <div className="space-y-1">
      <TreeNodeItem
        node={root}
        depth={0}
        selectedFile={selectedFile}
        entrySet={entrySet}
        onSelectFile={onSelectFile}
      />
    </div>
  );
};
