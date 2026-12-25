import React, { useEffect, useState } from 'react';
import { Scale } from 'lucide-react';
import { compareModpacks, type ModProjectDetail } from '../../packages/core/index.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { getProjectWithTeam } from '../lib/modrinthClient.ts';
import { formatDownloads, formatShortDate } from '../lib/format.ts';
import { EmptyState, ModIcon } from '../components/UI.tsx';

export const ComparePage: React.FC = () => {
  const { compareProjectIds, toggleCompareProject, modpacks } = useWorkspace();
  const [mode, setMode] = useState<'mods' | 'packs'>('mods');
  const [modDetails, setModDetails] = useState<Array<ModProjectDetail | null>>([]);
  const [loading, setLoading] = useState(false);

  const [leftPackId, setLeftPackId] = useState(modpacks[0]?.id ?? '');
  const [rightPackId, setRightPackId] = useState(modpacks[1]?.id ?? modpacks[0]?.id ?? '');

  useEffect(() => {
    if (compareProjectIds.length === 0) {
      setModDetails([]);
      return;
    }
    setLoading(true);
    Promise.all(
      compareProjectIds.map((id) =>
        getProjectWithTeam(id)
          .then((r) => r.project)
          .catch(() => null)
      )
    )
      .then(setModDetails)
      .finally(() => setLoading(false));
  }, [compareProjectIds]);

  const leftPack = modpacks.find((p) => p.id === leftPackId);
  const rightPack = modpacks.find((p) => p.id === rightPackId);
  const packDiff = leftPack && rightPack ? compareModpacks(leftPack, rightPack) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Compare</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Side-by-side factual metadata differences between projects or modpacks. No invented scores.
          </p>
        </div>
        <div className="flex items-center p-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)]">
          <button
            type="button"
            onClick={() => setMode('mods')}
            className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
              mode === 'mods' ? 'bg-[var(--elevated)] text-[var(--text)]' : 'text-[var(--text-muted)]'
            }`}
          >
            Projects ({compareProjectIds.length}/2)
          </button>
          <button
            type="button"
            onClick={() => setMode('packs')}
            className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
              mode === 'packs' ? 'bg-[var(--elevated)] text-[var(--text)]' : 'text-[var(--text-muted)]'
            }`}
          >
            Modpacks
          </button>
        </div>
      </div>

      {mode === 'mods' ? (
        compareProjectIds.length === 0 ? (
          <EmptyState
            icon={<Scale className="w-5 h-5" />}
            title="No projects selected to compare"
            description="Click Compare on any two projects in Explore or inside a mod detail page."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            {loading ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading project metadata...</div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)]">
                    <th className="p-4 text-[var(--text-muted)] font-medium w-44">Field</th>
                    {modDetails.map((proj, idx) =>
                      proj ? (
                        <th key={proj.id} className="p-4">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <ModIcon src={proj.icon_url} alt={proj.title} size="sm" />
                              <span className="text-sm font-semibold text-[var(--text)]">{proj.title}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleCompareProject(proj.id)}
                              className="text-[11px] text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </th>
                      ) : (
                        <th key={idx} className="p-4 text-[var(--text-muted)]">Unavailable</th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {[
                    ['Author', (p: ModProjectDetail) => p.author],
                    ['Description', (p: ModProjectDetail) => p.description],
                    ['Type', (p: ModProjectDetail) => p.project_type],
                    ['Downloads', (p: ModProjectDetail) => formatDownloads(p.downloads)],
                    ['Followers', (p: ModProjectDetail) => formatDownloads(p.follows)],
                    ['Loaders', (p: ModProjectDetail) => (p.loaders ?? []).join(', ') || '—'],
                    ['Client / Server', (p: ModProjectDetail) => `${p.client_side} / ${p.server_side}`],
                    ['License', (p: ModProjectDetail) => p.license_id || 'Unspecified'],
                    ['Updated', (p: ModProjectDetail) => formatShortDate(p.updated)],
                    ['Published', (p: ModProjectDetail) => formatShortDate(p.published)],
                  ].map(([label, getter]) => (
                    <tr key={label as string}>
                      <td className="p-3.5 text-[var(--text-muted)] font-medium">{label as string}</td>
                      {modDetails.map((proj, idx) => (
                        <td key={proj?.id ?? idx} className="p-3.5 text-[var(--text-secondary)]">
                          {proj ? (getter as (p: ModProjectDetail) => string)(proj) : '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )
      ) : modpacks.length < 2 ? (
        <EmptyState
          icon={<Scale className="w-5 h-5" />}
          title="Need at least two modpacks"
          description="Create or duplicate a modpack in Studio to compare added, removed, and mismatched versions."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={leftPackId}
              onChange={(e) => setLeftPackId(e.target.value)}
              className="h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
            >
              {modpacks.map((p) => (
                <option key={p.id} value={p.id}>
                  Left: {p.name}
                </option>
              ))}
            </select>
            <select
              value={rightPackId}
              onChange={(e) => setRightPackId(e.target.value)}
              className="h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
            >
              {modpacks.map((p) => (
                <option key={p.id} value={p.id}>
                  Right: {p.name}
                </option>
              ))}
            </select>
          </div>

          {packDiff && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2">
                <div className="font-semibold text-[var(--text)]">Only in {leftPack?.name} ({packDiff.missingInRight.length})</div>
                {packDiff.missingInRight.map((m) => (
                  <div key={m.projectId} className="text-[var(--text-secondary)]">− {m.title} ({m.versionNumber})</div>
                ))}
              </div>
              <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2">
                <div className="font-semibold text-[var(--text)]">Only in {rightPack?.name} ({packDiff.extraInRight.length})</div>
                {packDiff.extraInRight.map((m) => (
                  <div key={m.projectId} className="text-[var(--text-secondary)]">+ {m.title} ({m.versionNumber})</div>
                ))}
              </div>
              <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2">
                <div className="font-semibold text-[var(--text)]">Version differences ({packDiff.versionMismatches.length})</div>
                {packDiff.versionMismatches.map((d) => (
                  <div key={d.projectId} className="text-[var(--text-secondary)] font-mono">
                    {d.title}: {d.leftVersion} → {d.rightVersion}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
