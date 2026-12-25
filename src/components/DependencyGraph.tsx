import React, { useMemo, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize2, Search, Table2, GitBranch, AlertTriangle } from 'lucide-react';
import type { PackModEntry } from '../../packages/core/schemas.ts';
import { Button } from './UI.tsx';

interface DependencyGraphProps {
  mods: PackModEntry[];
  onOpenProject: (projectId: string) => void;
}

interface PositionedNode {
  mod: PackModEntry;
  x: number;
  y: number;
  role: 'user' | 'dependency' | 'orphan' | 'conflict';
  dependents: string[];
  deps: string[];
}

export const DependencyGraph: React.FC<DependencyGraphProps> = ({ mods, onOpenProject }) => {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{ startX: number; startY: number; ox: number; oy: number } | null>(null);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'graph' | 'table'>('graph');
  const [selectedId, setSelectedId] = useState<string | null>(mods[0]?.projectId ?? null);

  const { nodes, edges } = useMemo(() => {
    const byId = new Map(mods.map((m) => [m.projectId, m]));
    const dependentsMap = new Map<string, string[]>();
    const edgeList: Array<{ from: string; to: string; optional: boolean }> = [];

    for (const m of mods) {
      for (const d of m.dependencies) {
        if (!d.project_id || !byId.has(d.project_id)) continue;
        edgeList.push({ from: m.projectId, to: d.project_id, optional: d.dependency_type === 'optional' });
        const existing = dependentsMap.get(d.project_id) ?? [];
        if (!existing.includes(m.projectId)) existing.push(m.projectId);
        dependentsMap.set(d.project_id, existing);
      }
    }

    const userMods = mods.filter((m) => m.installedAs === 'user');
    const depMods = mods.filter((m) => m.installedAs !== 'user');

    const positioned: PositionedNode[] = [];
    const nodeW = 190;
    const colGap = 270;
    const rowGap = 78;

    const placeCol = (list: PackModEntry[], colX: number) => {
      list.forEach((mod, i) => {
        const dependents = dependentsMap.get(mod.projectId) ?? [];
        const deps = mod.dependencies
          .map((d) => d.project_id)
          .filter((id): id is string => Boolean(id && byId.has(id)));
        const role: PositionedNode['role'] =
          mod.compatibilityStatus === 'known-conflict'
            ? 'conflict'
            : mod.installedAs !== 'user' && dependents.length === 0
            ? 'orphan'
            : mod.installedAs === 'user'
            ? 'user'
            : 'dependency';

        positioned.push({
          mod,
          x: colX,
          y: 44 + i * rowGap,
          role,
          dependents,
          deps,
        });
      });
    };

    placeCol(userMods, 48);
    placeCol(depMods, 48 + colGap + nodeW * 0.15);

    return { nodes: positioned, edges: edgeList };
  }, [mods]);

  const byId = useMemo(() => new Map(nodes.map((n) => [n.mod.projectId, n])), [nodes]);
  const selected = (selectedId && byId.get(selectedId)) || nodes[0] || null;
  const q = query.trim().toLowerCase();

  const canvasHeight = Math.max(360, Math.max(
    nodes.filter((n) => n.mod.installedAs === 'user').length,
    nodes.filter((n) => n.mod.installedAs !== 'user').length
  ) * 78 + 96);

  const resetView = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  if (mods.length === 0) {
    return (
      <div className="p-8 text-center rounded-lg border border-dashed border-[var(--border)] text-sm text-[var(--text-muted)]">
        Add mods to inspect the dependency graph.
      </div>
    );
  }

  const roleColor = (role: PositionedNode['role']) => {
    switch (role) {
      case 'conflict':
        return 'var(--error)';
      case 'orphan':
        return 'var(--warning)';
      case 'dependency':
        return 'var(--text-secondary)';
      default:
        return 'var(--accent)';
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter nodes…"
              className="h-8 pl-8 pr-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] w-44"
            />
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[var(--accent)]" />User</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[var(--text-secondary)]" />Dependency</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[var(--warning)]" />Orphan</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[var(--error)]" />Conflict</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button size="sm" variant={view === 'graph' ? 'secondary' : 'ghost'} onClick={() => setView('graph')}>
            <GitBranch className="w-3.5 h-3.5" />
            Graph
          </Button>
          <Button size="sm" variant={view === 'table' ? 'secondary' : 'ghost'} onClick={() => setView('table')}>
            <Table2 className="w-3.5 h-3.5" />
            Table
          </Button>
          {view === 'graph' && (
            <>
              <Button size="sm" variant="ghost" onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.15).toFixed(2)))} aria-label="Zoom out">
                <ZoomOut className="w-3.5 h-3.5" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))} aria-label="Zoom in">
                <ZoomIn className="w-3.5 h-3.5" />
              </Button>
              <Button size="sm" variant="ghost" onClick={resetView} aria-label="Reset view">
                <Maximize2 className="w-3.5 h-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>

      {view === 'table' ? (
        <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2 font-medium">Project</th>
                <th className="px-3 py-2 font-medium">Role</th>
                <th className="px-3 py-2 font-medium">Version</th>
                <th className="px-3 py-2 font-medium">Requires</th>
                <th className="px-3 py-2 font-medium">Required By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {nodes
                .filter((n) => !q || n.mod.title.toLowerCase().includes(q))
                .map((n) => (
                  <tr key={n.mod.projectId} className="hover:bg-[var(--elevated)]/40">
                    <td className="px-3 py-2 font-medium text-[var(--text)]">
                      <button
                        type="button"
                        className="hover:text-[var(--accent)] hover:underline cursor-pointer text-left"
                        onClick={() => onOpenProject(n.mod.projectId)}
                      >
                        {n.mod.title}
                      </button>
                    </td>
                    <td className="px-3 py-2 capitalize" style={{ color: roleColor(n.role) }}>
                      {n.role}
                    </td>
                    <td className="px-3 py-2 font-mono text-[var(--text-secondary)]">{n.mod.versionNumber}</td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{n.deps.length}</td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{n.dependents.length}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[1fr_260px] gap-3">
          <div
            className="relative h-[440px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)] overflow-hidden cursor-grab active:cursor-grabbing select-none"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('g[data-node]')) return;
              setDragging({ startX: e.clientX, startY: e.clientY, ox: offset.x, oy: offset.y });
            }}
            onPointerMove={(e) => {
              if (!dragging) return;
              setOffset({
                x: dragging.ox + (e.clientX - dragging.startX),
                y: dragging.oy + (e.clientY - dragging.startY),
              });
            }}
            onPointerUp={() => setDragging(null)}
            onPointerLeave={() => setDragging(null)}
          >
            <svg width="100%" height="100%" viewBox={`0 0 640 ${canvasHeight}`} preserveAspectRatio="xMinYMin meet">
              <g transform={`translate(${offset.x}, ${offset.y}) scale(${zoom})`}>
                {/* Column labels */}
                <text x="48" y="24" fill="var(--text-muted)" fontSize="10" fontWeight="600">
                  USER-SELECTED ({nodes.filter((n) => n.mod.installedAs === 'user').length})
                </text>
                <text x="346" y="24" fill="var(--text-muted)" fontSize="10" fontWeight="600">
                  DEPENDENCIES ({nodes.filter((n) => n.mod.installedAs !== 'user').length})
                </text>

                {/* Edges */}
                {edges.map((edge, idx) => {
                  const from = byId.get(edge.from);
                  const to = byId.get(edge.to);
                  if (!from || !to) return null;
                  const active =
                    selected && (selected.mod.projectId === edge.from || selected.mod.projectId === edge.to);
                  const x1 = from.x + 196;
                  const y1 = from.y + 26;
                  const x2 = to.x;
                  const y2 = to.y + 26;
                  const cx = (x1 + x2) / 2;
                  return (
                    <path
                      key={`${edge.from}-${edge.to}-${idx}`}
                      d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={active ? 'var(--accent)' : 'var(--border)'}
                      strokeWidth={active ? 2 : 1.2}
                      strokeDasharray={edge.optional ? '4 4' : undefined}
                      opacity={selected && !active ? 0.25 : 0.85}
                    />
                  );
                })}

                {/* Nodes */}
                {nodes.map((n) => {
                  const matches = !q || n.mod.title.toLowerCase().includes(q);
                  const isSel = selected?.mod.projectId === n.mod.projectId;
                  const stroke = isSel ? 'var(--accent)' : roleColor(n.role);
                  return (
                    <g
                      key={n.mod.projectId}
                      data-node="true"
                      transform={`translate(${n.x}, ${n.y})`}
                      onClick={() => setSelectedId(n.mod.projectId)}
                      opacity={matches ? 1 : 0.2}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        width="196"
                        height="52"
                        rx="8"
                        fill="var(--surface)"
                        stroke={stroke}
                        strokeWidth={isSel ? 2 : 1.2}
                      />
                      <circle cx="14" cy="26" r="4" fill={roleColor(n.role)} />
                      <text
                        x="26"
                        y="22"
                        fill="var(--text)"
                        fontSize="12"
                        fontWeight="600"
                      >
                        {n.mod.title.length > 21 ? `${n.mod.title.slice(0, 20)}…` : n.mod.title}
                      </text>
                      <text x="26" y="39" fill="var(--text-muted)" fontSize="10" fontFamily="monospace">
                        {n.mod.versionNumber.length > 18
                          ? `${n.mod.versionNumber.slice(0, 17)}…`
                          : n.mod.versionNumber}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          {/* Node inspector */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-4">
            {selected ? (
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: roleColor(selected.role) }}>
                    {selected.role}
                  </div>
                  <h4 className="text-sm font-semibold text-[var(--text)] mt-0.5">{selected.mod.title}</h4>
                  <p className="text-xs font-mono text-[var(--text-muted)]">{selected.mod.versionNumber}</p>
                </div>

                {selected.role === 'orphan' && (
                  <div className="p-2.5 rounded-md bg-[var(--warning-soft)] border border-[var(--warning)]/30 text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-[var(--warning)] shrink-0 mt-0.5" />
                    No active mod in this pack declares this library as required.
                  </div>
                )}

                <div className="text-xs space-y-2">
                  <div>
                    <span className="text-[var(--text-muted)]">Depends on ({selected.deps.length}):</span>
                    {selected.deps.length === 0 ? (
                      <p className="text-[var(--text-muted)] italic mt-0.5">None in pack</p>
                    ) : (
                      <ul className="mt-1 space-y-0.5">
                        {selected.deps.map((id) => (
                          <li key={id}>
                            <button
                              type="button"
                              onClick={() => setSelectedId(id)}
                              className="text-[var(--accent)] hover:underline cursor-pointer text-left"
                            >
                              {byId.get(id)?.mod.title ?? id}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <span className="text-[var(--text-muted)]">Required by ({selected.dependents.length}):</span>
                    {selected.dependents.length === 0 ? (
                      <p className="text-[var(--text-muted)] italic mt-0.5">Nothing in pack</p>
                    ) : (
                      <ul className="mt-1 space-y-0.5">
                        {selected.dependents.map((id) => (
                          <li key={id}>
                            <button
                              type="button"
                              onClick={() => setSelectedId(id)}
                              className="text-[var(--accent)] hover:underline cursor-pointer text-left"
                            >
                              {byId.get(id)?.mod.title ?? id}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">Select a node to inspect relationships.</p>
            )}
            {selected && (
              <Button size="sm" variant="secondary" onClick={() => onOpenProject(selected.mod.projectId)}>
                Open mod details
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
