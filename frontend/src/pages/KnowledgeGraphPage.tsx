import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  GitBranch,
  Loader2,
  Maximize2,
  Network,
  Sparkles,
  Star,
  ZoomIn,
  ZoomOut,
  ArrowRight,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getUserAvatar } from '../lib/media';
import { GraphEdge, GraphNode, MAJORS, MajorCode } from '../types';

interface PositionedNode extends GraphNode {
  x: number;
  y: number;
}

const GEN_LABELS = ['F0 · Khởi nguồn', 'F1 · Kế thừa', 'F2 · Lan tỏa', 'F3 · Thế hệ mới', 'F4 · Tiếp nối'];

export const KnowledgeGraphPage: React.FC = () => {
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [stats, setStats] = useState({
    totalNodes: 0,
    totalEdges: 0,
    mentorCount: 0,
    maxGeneration: 0,
    source: 'SynapseBase Property Graph',
  });
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [majorFilter, setMajorFilter] = useState<string>('');

  // Interactive SVG camera & drag state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [customPositions, setCustomPositions] = useState<Record<string, { x: number; y: number }>>({});
  const dragRef = useRef<{
    kind: 'pan' | 'node';
    nodeId?: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    apiRequest<{
      nodes: GraphNode[];
      edges: GraphEdge[];
      stats: typeof stats;
    }>('/api/graph')
      .then((res) => {
        setNodes(res.nodes || []);
        setEdges(res.edges || []);
        if (res.stats) setStats(res.stats);
        if (res.nodes?.[0]) setSelectedId(res.nodes[0].id);
      })
      .finally(() => setLoading(false));
  }, []);

  // Deterministic hierarchical tree layout by Generation (F0 -> F1 -> F2 -> F3)
  const layoutNodes = useMemo<PositionedNode[]>(() => {
    const groups = new Map<number, GraphNode[]>();
    for (const n of nodes) {
      const g = n.generation || 0;
      const list = groups.get(g) || [];
      list.push(n);
      groups.set(g, list);
    }

    const sortedGens = Array.from(groups.keys()).sort((a, b) => a - b);
    const width = 940;
    const topPad = 128;
    const rowGap = 152;
    const out: PositionedNode[] = [];

    for (const gen of sortedGens) {
      const row = (groups.get(gen) || []).sort((a, b) => b.outDegree - a.outDegree || a.id.localeCompare(b.id));
      const count = row.length;
      const spacing = Math.min(250, Math.max(170, (width - 140) / Math.max(1, count)));
      const rowWidth = (count - 1) * spacing;
      const startX = width / 2 - rowWidth / 2;

      row.forEach((n, idx) => {
        const custom = customPositions[n.id];
        out.push({
          ...n,
          x: custom ? custom.x : startX + idx * spacing,
          y: custom ? custom.y : topPad + gen * rowGap,
        });
      });
    }
    return out;
  }, [nodes, customPositions]);

  const nodeMap = useMemo(() => new Map(layoutNodes.map((n) => [n.id, n])), [layoutNodes]);

  const selectedNode = selectedId ? nodeMap.get(selectedId) || null : null;
  const mentoredByList = useMemo(
    () =>
      selectedNode
        ? edges
            .filter((e) => e.to === selectedNode.id)
            .map((e) => ({ edge: e, node: nodeMap.get(e.from) }))
            .filter((x) => x.node)
        : [],
    [selectedNode, edges, nodeMap]
  );
  const mentoredList = useMemo(
    () =>
      selectedNode
        ? edges
            .filter((e) => e.from === selectedNode.id)
            .map((e) => ({ edge: e, node: nodeMap.get(e.to) }))
            .filter((x) => x.node)
        : [],
    [selectedNode, edges, nodeMap]
  );

  // Mouse drag handlers
  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-node-id]')) return;
    dragRef.current = {
      kind: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleNodeMouseDown = (e: React.MouseEvent, node: PositionedNode) => {
    e.stopPropagation();
    setSelectedId(node.id);
    dragRef.current = {
      kind: 'node',
      nodeId: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: node.x,
      origY: node.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragRef.current) return;
    const dx = (e.clientX - dragRef.current.startX) / zoom;
    const dy = (e.clientY - dragRef.current.startY) / zoom;

    if (dragRef.current.kind === 'pan') {
      setPan({ x: dragRef.current.origX + dx * zoom, y: dragRef.current.origY + dy * zoom });
    } else if (dragRef.current.nodeId) {
      const nid = dragRef.current.nodeId;
      setCustomPositions((prev) => ({
        ...prev,
        [nid]: { x: dragRef.current!.origX + dx, y: dragRef.current!.origY + dy },
      }));
    }
  };

  const handleMouseUp = () => {
    dragRef.current = null;
  };

  const resetCamera = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setCustomPositions({});
  };

  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((z) => Math.min(1.8, Math.max(0.55, Number((z + delta).toFixed(2)))));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [layoutNodes.length]);

  const svgHeight = Math.max(660, 190 + (stats.maxGeneration + 1) * 152);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-primary-800 rounded-3xl p-6 text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">
            <Network className="h-3.5 w-3.5 text-accent-300" />
            <span>Mạng lưới kế thừa tri thức</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold">Cây gia phả tri thức Unimentor</h1>
          <p className="mt-1 text-xs sm:text-sm text-primary-100 max-w-xl">
            Dòng chảy dìu dắt qua nhiều thế hệ sinh viên — chọn một thành viên để xem hành trình kết nối.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {[
            { label: 'Thành viên', value: stats.totalNodes },
            { label: 'Mentor', value: stats.mentorCount },
            { label: 'Kết nối lan tỏa', value: stats.totalEdges },
            { label: 'Thế hệ tri thức', value: `${stats.maxGeneration + 1} tầng` },
          ].map((st) => (
            <div key={st.label} className="rounded-2xl bg-white/15 border border-white/15 px-3.5 py-2 text-center backdrop-blur">
              <p className="text-lg font-extrabold">{st.value}</p>
              <p className="text-[10px] text-primary-100">{st.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Filter & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setMajorFilter('')}
            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
              majorFilter === '' ? 'bg-primary-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            Tất cả ngành
          </button>
          {(Object.keys(MAJORS) as MajorCode[]).map((code) => (
            <button
              key={code}
              onClick={() => setMajorFilter(majorFilter === code ? '' : code)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                majorFilter === code
                  ? 'text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-primary-300'
              }`}
              style={majorFilter === code ? { backgroundColor: MAJORS[code].color } : undefined}
            >
              {code}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
            className="rounded-xl p-2 text-slate-600 hover:bg-canvas"
            title="Thu nhỏ"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="px-2 font-mono text-xs font-bold text-slate-700">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
            className="rounded-xl p-2 text-slate-600 hover:bg-canvas"
            title="Phóng to"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            onClick={resetCamera}
            className="rounded-xl px-2.5 py-1.5 text-xs font-bold text-primary-700 hover:bg-primary-50 inline-flex items-center gap-1"
            title="Đặt lại bố cục"
          >
            <Maximize2 className="h-3.5 w-3.5" /> Đặt lại
          </button>
        </div>
      </div>

      {/* Main Interactive Graph + Node Detail Drawer */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* SVG Canvas */}
        <div className="min-w-0 lg:col-span-8 relative overflow-hidden rounded-3xl border border-stroke bg-white shadow-card">
          {/* Legend */}
          <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-3 rounded-2xl bg-white/90 px-3.5 py-2 text-[11px] font-semibold text-slate-600 shadow-sm border border-slate-100 backdrop-blur">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-primary-600 ring-2 ring-primary-200" /> Mentor đã duyệt
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-accent-500 ring-2 ring-accent-200" /> Mentee đang phát triển
            </span>
            <span className="text-slate-400">· Kéo nút hoặc kéo nền để di chuyển</span>
          </div>

          {loading ? (
            <div className="flex h-[560px] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
            </div>
          ) : layoutNodes.length === 0 ? (
            <div className="flex h-[560px] flex-col items-center justify-center p-8 text-center">
              <Network className="h-12 w-12 text-primary-200 mb-3" />
              <p className="text-sm font-bold text-slate-700">Đồ thị tri thức chưa có nút nào.</p>
              <p className="mt-1 text-xs text-slate-500">
                Chạy <code className="font-mono bg-canvas px-1.5 py-0.5 rounded">npm run seed</code> để khởi tạo cây gia phả 4 thế hệ ngay lập tức!
              </p>
            </div>
          ) : (
            <svg
              ref={svgRef}
              className="h-[580px] w-full cursor-grab active:cursor-grabbing select-none"
              viewBox={`0 0 940 ${svgHeight}`}
              onMouseDown={handleSvgMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              onDoubleClick={resetCamera}
            >
              <defs>
                <pattern id="dotGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1" fill="#cbd5e1" opacity="0.45" />
                </pattern>
                <marker id="arrowPine" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="rgb(var(--primary-800))" />
                </marker>
                <marker id="arrowBlossom" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="rgb(var(--accent-400))" />
                </marker>
              </defs>

              <rect width="100%" height="100%" fill="url(#dotGrid)" />

              <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                {/* Horizontal Generation Layer Bands */}
                {Array.from({ length: stats.maxGeneration + 1 }).map((_, gen) => (
                  <g key={gen}>
                    <line
                      x1="28"
                      y1={128 + gen * 152}
                      x2="912"
                      y2={128 + gen * 152}
                      stroke="rgb(var(--primary-800))"
                      strokeOpacity="0.07"
                      strokeDasharray="4 6"
                    />
                    <text
                      x="24"
                      y={128 + gen * 152 - 36}
                      fill="rgb(var(--primary-800))"
                      fillOpacity="0.5"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="Be Vietnam Pro, sans-serif"
                    >
                      {GEN_LABELS[gen] || `F${gen}`}
                    </text>
                  </g>
                ))}

                {/* Directed MENTORED Edges */}
                {edges.map((edge) => {
                  const from = nodeMap.get(edge.from);
                  const to = nodeMap.get(edge.to);
                  if (!from || !to) return null;

                  const highlighted = selectedId === from.id || selectedId === to.id;
                  const dimmed =
                    majorFilter &&
                    from.properties.majorCode !== majorFilter &&
                    to.properties.majorCode !== majorFilter;

                  // Start/end offsets at circle boundary (r ~ 34)
                  const dx = to.x - from.x;
                  const dy = to.y - from.y;
                  const dist = Math.hypot(dx, dy) || 1;
                  const sx = from.x + (dx / dist) * 34;
                  const sy = from.y + (dy / dist) * 34;
                  const ex = to.x - (dx / dist) * 40;
                  const ey = to.y - (dy / dist) * 40;
                  const midY = (sy + ey) / 2;
                  const pathD = `M ${sx} ${sy} C ${sx} ${midY}, ${ex} ${midY}, ${ex} ${ey}`;

                  return (
                    <g key={edge.id} opacity={dimmed ? 0.16 : 1}>
                      <path
                        d={pathD}
                        fill="none"
                        stroke={highlighted ? 'rgb(var(--accent-400))' : 'rgb(var(--primary-800))'}
                        strokeOpacity={highlighted ? 0.9 : 0.35}
                        strokeWidth={highlighted ? 3 : 2}
                        markerEnd={highlighted ? 'url(#arrowBlossom)' : 'url(#arrowPine)'}
                      />
                      {highlighted && (
                        <path
                          d={pathD}
                          fill="none"
                          stroke="rgb(var(--accent-400))"
                          strokeWidth="2.5"
                          className="edge-animated"
                        />
                      )}
                    </g>
                  );
                })}

                {/* Interactive Student / Mentor Nodes */}
                {layoutNodes.map((node) => {
                  const isSelected = selectedId === node.id;
                  const dimmed = majorFilter && node.properties.majorCode !== majorFilter;
                  const isMentor = node.properties.isMentor;
                  const ringColor = isSelected ? 'rgb(var(--accent-400))' : isMentor ? 'rgb(var(--primary-800))' : 'rgb(var(--accent-400))';

                  return (
                    <g
                      key={node.id}
                      data-node-id={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onMouseDown={(e) => handleNodeMouseDown(e, node)}
                      className="cursor-pointer"
                      opacity={dimmed ? 0.25 : 1}
                    >
                      {/* Selection Halo */}
                      {isSelected && (
                        <circle r="43" fill="rgb(var(--accent-400))" fillOpacity="0.16" stroke="rgb(var(--accent-400))" strokeWidth="1.5" strokeDasharray="4 3" />
                      )}

                      {/* Outer Ring */}
                      <circle r="33" fill="#ffffff" stroke={ringColor} strokeWidth={isSelected ? 4 : 3} />

                      {/* Inner Colored Avatar Circle */}
                      <circle r="27" fill={node.properties.avatarColor || 'rgb(var(--primary-800))'} />

                      {/* Initials */}
                      <text
                        textAnchor="middle"
                        dy="5"
                        fill="#ffffff"
                        fontSize="15"
                        fontWeight="800"
                        fontFamily="Be Vietnam Pro, sans-serif"
                      >
                        {node.properties.name.split(' ').slice(-1)[0]?.[0] || 'U'}
                      </text>

                      {/* Generation + Major Badge on Top-Right */}
                      <g transform="translate(22, -24)">
                        <rect x="-15" y="-10" width="32" height="18" rx="9" fill={isMentor ? 'rgb(var(--primary-800))' : 'rgb(var(--accent-300))'} stroke="#fff" strokeWidth="2" />
                        <text textAnchor="middle" dy="3" fill="#fff" fontSize="9" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                          {node.properties.majorCode}
                        </text>
                      </g>

                      {/* Name & Student ID Label below */}
                      <g transform="translate(0, 48)">
                        <rect x="-66" y="-12" width="132" height="34" rx="10" fill="#ffffff" fillOpacity="0.92" stroke="#e2e8f0" strokeWidth="1" />
                        <text
                          textAnchor="middle"
                          y="1"
                          fill="#0f172a"
                          fontSize="11"
                          fontWeight="700"
                          fontFamily="Be Vietnam Pro, sans-serif"
                        >
                          {node.properties.name}
                        </text>
                        <text
                          textAnchor="middle"
                          y="15"
                          fill="#64748b"
                          fontSize="9.5"
                          fontWeight="600"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {node.properties.cohort} · {node.properties.studentId} · F{node.generation}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}
        </div>

        {/* Node Detail Inspector Panel */}
        <div className="min-w-0 lg:col-span-4">
          <div className="rounded-3xl border border-primary-600/15 bg-white p-5 shadow-card space-y-5 sticky top-20">
            {!selectedNode ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Chọn bất kỳ thành viên nào trên Cây gia phả tri thức để xem hồ sơ và hành trình kết nối chi tiết.
              </div>
            ) : (
              <>
                <div className="flex items-start gap-3.5">
                  <img
                    src={getUserAvatar({
                      id: selectedNode.properties.userId,
                      studentId: selectedNode.properties.studentId,
                      avatarUrl: selectedNode.properties.avatarUrl,
                    })}
                    alt={selectedNode.properties.name}
                    className="h-14 w-14 shrink-0 rounded-2xl object-cover object-[50%_18%] border-2 border-stroke shadow-sm"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          selectedNode.properties.isMentor ? 'bg-primary-600 text-white' : 'bg-accent-100 text-accent-800'
                        }`}
                      >
                        {selectedNode.properties.isMentor ? 'Mentor' : 'Mentee'} · F{selectedNode.generation}
                      </span>
                      <span className="font-mono text-xs text-slate-500">{selectedNode.properties.studentId}</span>
                    </div>
                    <h2 className="mt-1 text-base font-extrabold text-slate-900">{selectedNode.properties.name}</h2>
                    <p className="text-xs font-medium text-primary-700">
                      Khóa {selectedNode.properties.cohort} · {selectedNode.properties.majorName}
                    </p>
                  </div>
                </div>

                {selectedNode.properties.headline && (
                  <p className="rounded-2xl bg-canvas p-3 text-xs text-slate-700 border border-slate-100">
                    {selectedNode.properties.headline}
                  </p>
                )}

                {/* Stats */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-primary-50/70 p-3 border border-primary-100">
                    <p className="text-lg font-extrabold text-primary-700">{selectedNode.properties.sessionsCompleted}</p>
                    <p className="text-[10px] font-semibold text-slate-500">Buổi 1–1</p>
                  </div>
                  <div className="rounded-2xl bg-accent-50/70 p-3 border border-accent-100">
                    <p className="text-lg font-extrabold text-accent-700">{selectedNode.properties.sosResolved}</p>
                    <p className="text-[10px] font-semibold text-slate-500">SOS đã gỡ</p>
                  </div>
                  <div className="rounded-2xl bg-amber-50/70 p-3 border border-amber-100">
                    <p className="text-lg font-extrabold text-amber-600 flex items-center justify-center gap-0.5">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      {selectedNode.properties.ratingAvg?.toFixed(1) || '5.0'}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-500">Đánh giá</p>
                  </div>
                </div>

                {/* Top Skills */}
                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Kỹ năng nổi bật
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {(selectedNode.properties.skills || []).length > 0 ? (
                      selectedNode.properties.skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-full bg-primary-50 border border-primary-100 px-2.5 py-0.5 text-xs font-semibold text-primary-700"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400">Đang cập nhật kỹ năng</span>
                    )}
                  </div>
                </div>

                {/* Lineage Connections */}
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <GitBranch className="h-3.5 w-3.5 text-primary-600" /> Dòng chảy lan tỏa tri thức
                  </h3>

                  {mentoredByList.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-500">Được hướng dẫn bởi:</p>
                      {mentoredByList.map(({ node, edge }) => (
                        <button
                          key={edge.id}
                          onClick={() => setSelectedId(node!.id)}
                          className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-canvas/60 px-3 py-2 text-left text-xs hover:border-primary-400 transition"
                        >
                          <div>
                            <p className="font-bold text-slate-800">{node!.properties.name}</p>
                            {edge.properties?.topic && (
                              <p className="text-[10px] text-slate-500 line-clamp-1">{edge.properties.topic}</p>
                            )}
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                        </button>
                      ))}
                    </div>
                  )}

                  {mentoredList.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Đã trực tiếp dẫn dắt ({mentoredList.length}):
                      </p>
                      {mentoredList.map(({ node, edge }) => (
                        <button
                          key={edge.id}
                          onClick={() => setSelectedId(node!.id)}
                          className="flex w-full items-center justify-between rounded-xl border border-primary-200/80 bg-primary-50/40 px-3 py-2 text-left text-xs hover:border-accent-400 transition"
                        >
                          <div>
                            <p className="font-bold text-primary-900">
                              {node!.properties.name}{' '}
                              <span className="font-normal text-primary-600">
                                ({node!.properties.isMentor ? 'Đã thành Mentor!' : node!.properties.cohort})
                              </span>
                            </p>
                            {edge.properties?.topic && (
                              <p className="text-[10px] text-slate-500 line-clamp-1">{edge.properties.topic}</p>
                            )}
                          </div>
                          <Sparkles className="h-3.5 w-3.5 text-accent-500 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {selectedNode.properties.isMentor && (
                  <Link
                    to={`/mentors/${selectedNode.id}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-600 px-4 py-3 text-xs font-bold text-white shadow-md shadow-primary-600/20 hover:bg-primary-700 transition"
                  >
                    <Bot className="h-4 w-4 text-accent-200" />
                    Mở Hồ sơ & Chat AI Twin 24/7
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
