import React, { useMemo, useState } from 'react';
import { ArrowRight, Code2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { AnalysisReport, ModuleNode } from '../types';

interface DependencyGraphProps {
  report: AnalysisReport;
  selectedFile: string | null;
  onSelectFile: (filePath: string) => void;
  onOpenCode: (filePath: string, line?: number) => void;
}

interface PositionedNode {
  module: ModuleNode;
  x: number;
  y: number;
  layer: number;
}

const NODE_W = 200;
const NODE_H = 62;
const COL_GAP = 86;
const ROW_GAP = 26;
const PADDING = 40;

export const DependencyGraph: React.FC<DependencyGraphProps> = ({
  report,
  selectedFile,
  onSelectFile,
  onOpenCode,
}) => {
  const [zoom, setZoom] = useState(1);

  const layout = useMemo(() => {
    const entrySet = new Set(report.entryPoints);
    const layerMap = new Map<string, number>();

    // Compute topological depth from entry points / zero in-degree roots
    const roots = report.modules.filter(
      (m) => entrySet.has(m.path) || m.dependents.length === 0,
    );
    const queue: Array<{ path: string; depth: number }> = roots.map((r) => ({
      path: r.path,
      depth: 0,
    }));
    for (const r of roots) {
      layerMap.set(r.path, 0);
    }

    const modByPath = new Map(report.modules.map((m) => [m.path, m]));
    let guard = 0;
    while (queue.length > 0 && guard < 400) {
      guard += 1;
      const cur = queue.shift()!;
      const mod = modByPath.get(cur.path);
      if (!mod) continue;
      for (const dep of mod.dependencies) {
        const nextDepth = Math.min(cur.depth + 1, 5);
        const existing = layerMap.get(dep);
        if (existing === undefined || nextDepth > existing) {
          layerMap.set(dep, nextDepth);
          queue.push({ path: dep, depth: nextDepth });
        }
      }
    }

    for (const mod of report.modules) {
      if (!layerMap.has(mod.path)) {
        layerMap.set(mod.path, mod.dependencies.length > 0 ? 1 : 2);
      }
    }

    const columns = new Map<number, ModuleNode[]>();
    for (const mod of report.modules) {
      const layer = layerMap.get(mod.path) ?? 0;
      const bucket = columns.get(layer) ?? [];
      bucket.push(mod);
      columns.set(layer, bucket);
    }

    const sortedLayers = Array.from(columns.keys()).sort((a, b) => a - b);
    const nodes: PositionedNode[] = [];
    const posByPath = new Map<string, PositionedNode>();
    let maxRows = 1;

    sortedLayers.forEach((layerKey, colIndex) => {
      const items = (columns.get(layerKey) ?? []).sort((a, b) => a.path.localeCompare(b.path));
      maxRows = Math.max(maxRows, items.length);
      items.forEach((mod, rowIndex) => {
        const node: PositionedNode = {
          module: mod,
          x: PADDING + colIndex * (NODE_W + COL_GAP),
          y: PADDING + rowIndex * (NODE_H + ROW_GAP),
          layer: colIndex,
        };
        nodes.push(node);
        posByPath.set(mod.path, node);
      });
    });

    const width = Math.max(760, PADDING * 2 + sortedLayers.length * NODE_W + Math.max(0, sortedLayers.length - 1) * COL_GAP);
    const height = Math.max(380, PADDING * 2 + maxRows * NODE_H + Math.max(0, maxRows - 1) * ROW_GAP);

    return { nodes, posByPath, width, height };
  }, [report]);

  const activeModule = useMemo(
    () => report.modules.find((m) => m.path === selectedFile) ?? report.modules[0] ?? null,
    [report.modules, selectedFile],
  );

  const upstreamSet = useMemo(
    () => new Set(activeModule?.dependents ?? []),
    [activeModule],
  );
  const downstreamSet = useMemo(
    () => new Set(activeModule?.dependencies ?? []),
    [activeModule],
  );

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-5 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">交互式模块依赖调用拓扑图</h2>
          <p className="text-xs text-[#475569]">
            点击任意模块节点，高亮其上游调用方与下游依赖项，快速理清调用链路
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden items-center gap-3 text-xs text-[#475569] md:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#0F172A]" />
              当前选中
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#16A34A]" />
              上游调用方
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#0F172A] bg-white" />
              下游依赖
            </span>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, Math.round((z - 0.15) * 100) / 100))}
              title="缩小画布"
              className="rounded p-1 text-[#475569] hover:bg-white hover:text-[#0F172A]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[42px] text-center font-mono text-xs text-[#475569]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.45, Math.round((z + 0.15) * 100) / 100))}
              title="放大画布"
              className="rounded p-1 text-[#475569] hover:bg-white hover:text-[#0F172A]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              title="重置缩放"
              className="rounded p-1 text-[#475569] hover:bg-white hover:text-[#0F172A]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="min-h-[340px] flex-1 overflow-auto bg-[#F9FAFB]/40 p-4">
          <svg
            data-testid="dependency-graph-svg"
            width={layout.width * zoom}
            height={layout.height * zoom}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="mx-auto block rounded-xl border border-[#E5E7EB] bg-white"
          >
            <defs>
              <marker
                id="arrow-default"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,1 L7,4 L0,7 Z" fill="#94A3B8" />
              </marker>
              <marker
                id="arrow-downstream"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,1 L7,4 L0,7 Z" fill="#0F172A" />
              </marker>
              <marker
                id="arrow-upstream"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,1 L7,4 L0,7 Z" fill="#16A34A" />
              </marker>
            </defs>

            {report.edges.map((edge) => {
              const from = layout.posByPath.get(edge.source);
              const to = layout.posByPath.get(edge.target);
              if (!from || !to) return null;

              const x1 = from.x + NODE_W;
              const y1 = from.y + NODE_H / 2;
              const x2 = to.x;
              const y2 = to.y + NODE_H / 2;
              const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
              const pathD = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

              const isDownstream = activeModule?.path === edge.source;
              const isUpstream = activeModule?.path === edge.target;
              const stroke = isUpstream ? '#16A34A' : isDownstream ? '#0F172A' : '#CBD5E1';
              const strokeWidth = isUpstream || isDownstream ? 2.2 : 1.25;
              const markerEnd = isUpstream
                ? 'url(#arrow-upstream)'
                : isDownstream
                  ? 'url(#arrow-downstream)'
                  : 'url(#arrow-default)';

              return (
                <path
                  key={`${edge.source}->${edge.target}`}
                  d={pathD}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  markerEnd={markerEnd}
                  opacity={activeModule && !isDownstream && !isUpstream ? 0.45 : 1}
                />
              );
            })}

            {layout.nodes.map((node) => {
              const path = node.module.path;
              const isSelected = activeModule?.path === path;
              const isUpstream = upstreamSet.has(path);
              const isDownstream = downstreamSet.has(path);
              const isDimmed = Boolean(activeModule && !isSelected && !isUpstream && !isDownstream);

              const fill = isSelected ? '#0F172A' : '#FFFFFF';
              const stroke = isSelected
                ? '#0F172A'
                : isUpstream
                  ? '#16A34A'
                  : isDownstream
                    ? '#0F172A'
                    : '#E5E7EB';
              const strokeWidth = isSelected || isUpstream || isDownstream ? 2 : 1;
              const titleColor = isSelected ? '#FFFFFF' : '#0F172A';
              const subColor = isSelected ? '#CBD5E1' : '#64748B';

              const shortDir =
                node.module.directory.length > 24
                  ? `...${node.module.directory.slice(-21)}`
                  : node.module.directory;
              const shortName =
                node.module.name.length > 22
                  ? `${node.module.name.slice(0, 19)}...`
                  : node.module.name;

              return (
                <g
                  key={path}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => onSelectFile(path)}
                  className="cursor-pointer"
                  opacity={isDimmed ? 0.48 : 1}
                  data-testid={`graph-node-${path}`}
                >
                  <rect
                    width={NODE_W}
                    height={NODE_H}
                    rx={10}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                  />
                  <text
                    x={12}
                    y={23}
                    fontSize="12"
                    fontWeight="600"
                    fill={titleColor}
                  >
                    {shortName}
                  </text>
                  <text x={12} y={40} fontSize="10" fill={subColor}>
                    {shortDir}
                  </text>
                  <text x={12} y={53} fontSize="10" fill={isUpstream ? '#16A34A' : subColor}>
                    {node.module.language} · {node.module.symbols.length} 符号 · 复杂度 {node.module.complexity}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {activeModule && (
          <div className="w-full shrink-0 overflow-y-auto border-t border-[#E5E7EB] bg-[#F9FAFB] p-4 lg:w-80 lg:border-l lg:border-t-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-block rounded border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#475569]">
                  {activeModule.language}
                </span>
                <h3 className="mt-1.5 break-all text-sm font-semibold text-[#0F172A]">
                  {activeModule.path}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onOpenCode(activeModule.path, 1)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#0F172A] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E293B]"
              >
                <Code2 className="h-3.5 w-3.5" />
                源码
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-2 text-center">
                <div className="font-mono text-sm font-semibold text-[#0F172A]">{activeModule.lines}</div>
                <div className="text-[11px] text-[#94A3B8]">代码行</div>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-2 text-center">
                <div className="font-mono text-sm font-semibold text-[#0F172A]">
                  {activeModule.symbols.length}
                </div>
                <div className="text-[11px] text-[#94A3B8]">核心符号</div>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-2 text-center">
                <div className="font-mono text-sm font-semibold text-[#0F172A]">
                  {activeModule.complexity}
                </div>
                <div className="text-[11px] text-[#94A3B8]">复杂度</div>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 text-xs font-semibold text-[#0F172A]">
                上游调用方（{activeModule.dependents.length}）
              </div>
              {activeModule.dependents.length > 0 ? (
                <div className="space-y-1">
                  {activeModule.dependents.map((caller) => (
                    <button
                      key={caller}
                      type="button"
                      onClick={() => onSelectFile(caller)}
                      className="flex w-full items-center justify-between rounded-md border border-[#16A34A]/30 bg-white px-2.5 py-1.5 text-left text-xs text-[#0F172A] hover:bg-[#F9FAFB]"
                    >
                      <span className="truncate font-mono">{caller}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 text-[#16A34A]" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#94A3B8]">无上游调用方（入口或独立模块）</p>
              )}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 text-xs font-semibold text-[#0F172A]">
                下游依赖模块（{activeModule.dependencies.length}）
              </div>
              {activeModule.dependencies.length > 0 ? (
                <div className="space-y-1">
                  {activeModule.dependencies.map((dep) => (
                    <button
                      key={dep}
                      type="button"
                      onClick={() => onSelectFile(dep)}
                      className="flex w-full items-center justify-between rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-left text-xs text-[#0F172A] hover:border-[#0F172A]"
                    >
                      <span className="truncate font-mono">{dep}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 text-[#475569]" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#94A3B8]">无内部项目依赖</p>
              )}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 text-xs font-semibold text-[#0F172A]">
                导出与顶层符号（{activeModule.symbols.length}）
              </div>
              {activeModule.symbols.length > 0 ? (
                <div className="space-y-1">
                  {activeModule.symbols.slice(0, 8).map((sym) => (
                    <button
                      key={`${sym.name}-${sym.line}`}
                      type="button"
                      onClick={() => onOpenCode(activeModule.path, sym.line)}
                      className="flex w-full items-center justify-between rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-left text-xs hover:border-[#0F172A]"
                    >
                      <span className="truncate font-mono font-medium text-[#0F172A]">{sym.name}</span>
                      <span className="shrink-0 font-mono text-[11px] text-[#94A3B8]">
                        L{sym.line}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#94A3B8]">该文件暂无提取出的顶层符号</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
