import React, { useEffect, useState } from 'react';
import { X, Server, PackagePlus, ChevronDown, ChevronUp } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import {
  HARDWARE_PRESETS,
  HOSTING_PROVIDERS,
  createDefaultServerProfile,
  type HostingProviderId,
  type ModLoader,
} from '../../packages/core/index.ts';
import { VersionSelect } from './VersionSelect.tsx';
import { Button } from './UI.tsx';

export const CreatePackModal: React.FC = () => {
  const {
    createPackOpen,
    setCreatePackOpen,
    createPackKind,
    setCreatePackKind,
    createModpack,
    preferences,
    setRoute,
  } = useWorkspace();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mcVersion, setMcVersion] = useState(preferences.defaultMcVersion);
  const [loader, setLoader] = useState<ModLoader>(preferences.defaultLoader);
  const [deviceType, setDeviceType] = useState(preferences.defaultHardwareProfileId);
  const [ramMB, setRamMB] = useState(preferences.defaultAllocatedRamMB);
  const [tagsText, setTagsText] = useState('');
  const [hostId, setHostId] = useState<HostingProviderId>('falix');
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    if (!createPackOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCreatePackOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [createPackOpen, setCreatePackOpen]);

  if (!createPackOpen) return null;

  const isMultiplayer = createPackKind === 'multiplayer';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);
    if (isMultiplayer && !tags.includes('multiplayer')) {
      tags.push('multiplayer');
    }
    createModpack({
      name: name.trim(),
      description: description.trim(),
      minecraftVersion: mcVersion,
      loader,
      tags,
      hardwareProfileId: deviceType,
      allocatedRamMB: ramMB,
      projectKind: createPackKind,
      serverProfile: isMultiplayer
        ? createDefaultServerProfile(hostId, mcVersion, loader)
        : undefined,
    });
    setName('');
    setDescription('');
    setTagsText('');
    setShowMore(false);
    setCreatePackOpen(false);
    setRoute('modpacks');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-pack-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) setCreatePackOpen(false);
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl max-h-[90vh] overflow-y-auto animate-[modx-modal-in_160ms_ease-out]"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="create-pack-heading" className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
            {isMultiplayer ? (
              <>
                <Server className="w-4 h-4 text-[#C69AF9]" />
                New multiplayer server project
              </>
            ) : (
              <>
                <PackagePlus className="w-4 h-4 text-[var(--accent)]" />
                Create custom modpack
              </>
            )}
          </h2>
          <button
            type="button"
            onClick={() => setCreatePackOpen(false)}
            className="text-[var(--text-muted)] hover:text-[var(--text)] p-1 rounded cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Project kind quick switch */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg)] mb-4">
          <button
            type="button"
            onClick={() => setCreatePackKind('singleplayer')}
            className={`h-8 rounded text-xs font-medium transition-colors cursor-pointer ${
              !isMultiplayer ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Single-player pack
          </button>
          <button
            type="button"
            onClick={() => setCreatePackKind('multiplayer')}
            className={`h-8 rounded text-xs font-medium transition-colors cursor-pointer ${
              isMultiplayer ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Multiplayer server
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Project name
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isMultiplayer ? 'e.g. Friends SMP 1.21' : 'e.g. Ember & Stone Survival'}
              className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Minecraft version
              </label>
              <VersionSelect
                value={mcVersion}
                onChange={(v) => setMcVersion(v)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Mod loader
              </label>
              <select
                value={loader}
                onChange={(e) => setLoader(e.target.value as ModLoader)}
                className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              >
                <option value="fabric">Fabric</option>
                <option value="neoforge">NeoForge</option>
                <option value="forge">Forge</option>
                <option value="quilt">Quilt</option>
              </select>
            </div>
          </div>

          {isMultiplayer && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Target hosting provider (editable later)
              </label>
              <select
                value={hostId}
                onChange={(e) => setHostId(e.target.value as HostingProviderId)}
                className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              >
                {HOSTING_PROVIDERS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Progressive Disclosure for optional details */}
          <button
            type="button"
            onClick={() => setShowMore((s) => !s)}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            {showMore ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {showMore ? 'Hide optional settings' : 'More options (description, hardware, tags)'}
          </button>

          {showMore && (
            <div className="space-y-4 pt-1 border-t border-[var(--border-subtle)]">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Description (optional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short summary of the gameplay experience"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Target hardware profile
                  </label>
                  <select
                    value={deviceType}
                    onChange={(e) => {
                      const id = e.target.value as typeof deviceType;
                      setDeviceType(id);
                      const found = HARDWARE_PRESETS.find((p) => p.deviceType === id);
                      if (found) setRamMB(found.allocatedRamMB);
                    }}
                    className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                  >
                    {HARDWARE_PRESETS.map((p) => (
                      <option key={p.id} value={p.deviceType}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Allocated RAM (MB)
                  </label>
                  <input
                    type="number"
                    min={1024}
                    max={32768}
                    step={256}
                    value={ramMB}
                    onChange={(e) => setRamMB(Number(e.target.value) || 2048)}
                    className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="fantasy, lightweight, multiplayer"
                  className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setCreatePackOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={!name.trim()}>
            {isMultiplayer ? 'Create server project' : 'Create empty pack'}
          </Button>
        </div>
      </form>
    </div>
  );
};

