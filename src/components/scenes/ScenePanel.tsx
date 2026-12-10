/**
 * ScenePanel Component - Kontrast Live Studio
 * Professional Scene Organizer with custom scene creation, rename, duplicate, delete,
 * and a persistent Saved Scenes library ("Guardadas") to store and reuse scenes across profiles.
 */

import React, { useState } from 'react';
import {
  Plus,
  Copy,
  Trash2,
  Edit2,
  Check,
  BookmarkPlus,
  FolderOpen,
  X,
  RefreshCw,
} from 'lucide-react';
import { StudioScene, SavedSceneTemplate } from '../../types';

interface ScenePanelProps {
  scenes: StudioScene[];
  activeSceneId: string;
  previewSceneId?: string | null;
  savedScenes?: SavedSceneTemplate[];
  onSelectScene: (sceneId: string) => void;
  onCreateScene: (customName?: string, copyFromPreview?: boolean) => void;
  onDuplicateScene: (sceneId: string) => void;
  onDeleteScene: (sceneId: string) => void;
  onRenameScene: (sceneId: string, newName: string) => void;
  onSaveSceneTemplate?: (sceneId: string) => void;
  onLoadSavedScene?: (templateId: string) => void;
  onUpdateSavedScene?: (templateId: string) => void;
  onDeleteSavedScene?: (templateId: string) => void;
}

export const ScenePanel: React.FC<ScenePanelProps> = ({
  scenes,
  activeSceneId,
  previewSceneId = null,
  savedScenes = [],
  onSelectScene,
  onCreateScene,
  onDuplicateScene,
  onDeleteScene,
  onRenameScene,
  onSaveSceneTemplate,
  onLoadSavedScene,
  onUpdateSavedScene,
  onDeleteSavedScene,
}) => {
  const [viewMode, setViewMode] = useState<'active' | 'saved'>('active');
  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [newSceneName, setNewSceneName] = useState<string>('');
  const [copyFromPvw, setCopyFromPvw] = useState<boolean>(false);
  const [justSavedId, setJustSavedId] = useState<string | null>(null);

  const startRename = (scene: StudioScene) => {
    setEditingSceneId(scene.id);
    setEditingName(scene.name);
  };

  const saveRename = (sceneId: string) => {
    if (editingName.trim()) {
      onRenameScene(sceneId, editingName.trim());
    }
    setEditingSceneId(null);
  };

  const handleConfirmCreate = () => {
    onCreateScene(newSceneName.trim() || undefined, copyFromPvw);
    setNewSceneName('');
    setCopyFromPvw(false);
    setShowCreateForm(false);
    setViewMode('active');
  };

  const handleTriggerSaveScene = (sceneId: string) => {
    onSaveSceneTemplate?.(sceneId);
    setJustSavedId(sceneId);
    setTimeout(() => {
      setJustSavedId((curr) => (curr === sceneId ? null : curr));
    }, 1500);
  };

  const cuedSceneId = previewSceneId || activeSceneId;

  return (
    <div className="flex-1 flex flex-col bg-[#0e1219] min-h-0 select-none">
      {/* Slim Action Bar */}
      <div className="h-8 px-2 bg-[#0b0e14] border-b border-neutral-800/80 flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center bg-[#080a0f] p-0.5 rounded border border-neutral-800/80 text-[10px] font-mono">
          <button
            type="button"
            onClick={() => setViewMode('active')}
            className={`px-1.5 py-0.5 rounded transition-colors ${
              viewMode === 'active'
                ? 'bg-slate-800 text-slate-100 font-semibold'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            Cenas ({scenes.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('saved')}
            className={`px-1.5 py-0.5 rounded transition-colors ${
              viewMode === 'saved'
                ? 'bg-sky-950/70 text-sky-300 font-semibold'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            Guardadas ({savedScenes.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowCreateForm((v) => !v);
            setViewMode('active');
          }}
          className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium transition-colors shrink-0 ${
            showCreateForm
              ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300'
              : 'bg-[#151b26] hover:bg-slate-800 text-slate-200 hover:text-emerald-300 border-neutral-700/80'
          }`}
          title="Criar Nova Cena no Preview (PVW)"
        >
          <Plus className="w-3 h-3 text-emerald-400" />
          <span>Nova Cena</span>
        </button>
      </div>

      {/* Inline Scene Creation Drawer */}
      {showCreateForm && (
        <div className="p-2 bg-[#0b0f16] border-b border-neutral-800/80 space-y-1.5 shrink-0">
          <div className="flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={newSceneName}
              onChange={(e) => setNewSceneName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirmCreate();
                if (e.key === 'Escape') setShowCreateForm(false);
              }}
              placeholder={`Cena ${scenes.length + 1}`}
              className="flex-1 bg-[#080a0f] border border-neutral-700 rounded px-2 py-1 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500/70"
            />
            <button
              type="button"
              onClick={handleConfirmCreate}
              className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold shrink-0"
            >
              Criar
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400"
              title="Cancelar"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <label className="flex items-center gap-1.5 text-[10px] text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={copyFromPvw}
              onChange={(e) => setCopyFromPvw(e.target.checked)}
              className="rounded border-neutral-700 bg-[#080a0f] text-emerald-500 focus:ring-0"
            />
            <span>Copiar fontes da cena atual em Preview</span>
          </label>
        </div>
      )}

      {viewMode === 'active' ? (
        /* Active Studio Scenes List */
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {scenes.map((scene, index) => {
            const isProgram = scene.id === activeSceneId;
            const isPreview = scene.id === previewSceneId;
            const isEditing = scene.id === editingSceneId;
            const isSavedFlash = justSavedId === scene.id;

            const cardClass =
              isProgram && isPreview
                ? 'bg-[#151b26] border-amber-500/70'
                : isPreview
                ? 'bg-[#0e1915] border-emerald-500/70'
                : isProgram
                ? 'bg-[#190e12] border-rose-500/60'
                : 'bg-[#0b0e14] border-neutral-800/80 hover:bg-[#131923] hover:border-neutral-700/80';

            return (
              <div
                key={scene.id}
                onClick={() => onSelectScene(scene.id)}
                title="Clique para carregar a cena no Preview (PVW)"
                className={`group flex items-center justify-between p-2 rounded-lg border cursor-pointer transition-colors ${cardClass}`}
              >
                {/* Scene Index + Name */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className={`w-8 h-6 rounded overflow-hidden shrink-0 flex items-center justify-center border text-[10px] font-mono tabular-nums ${
                      isPreview
                        ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300 font-semibold'
                        : isProgram
                        ? 'bg-rose-950/60 border-rose-500/60 text-rose-300 font-semibold'
                        : 'bg-[#080a0f] border-neutral-800 text-slate-500'
                    }`}
                  >
                    {String(index + 1).padStart(2, '0')}
                  </div>

                  {isEditing ? (
                    <div
                      className="flex items-center gap-1 flex-1 min-w-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveRename(scene.id);
                          if (e.key === 'Escape') setEditingSceneId(null);
                        }}
                        autoFocus
                        className="w-full bg-[#080a0f] text-xs text-slate-100 px-2 py-0.5 rounded border border-emerald-500/80 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => saveRename(scene.id)}
                        className="p-1 text-emerald-400 hover:text-emerald-300"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p
                          className={`text-xs font-semibold truncate ${
                            isPreview
                              ? 'text-emerald-300'
                              : isProgram
                              ? 'text-rose-300'
                              : 'text-slate-200'
                          }`}
                        >
                          {scene.name}
                        </p>
                        {isPreview && (
                          <span className="text-[9px] font-mono font-bold text-emerald-400 shrink-0">
                            PVW
                          </span>
                        )}
                        {isProgram && (
                          <span className="text-[9px] font-mono font-bold text-rose-400 shrink-0">
                            PGM
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                        {scene.sources.length} {scene.sources.length === 1 ? 'fonte' : 'fontes'}
                      </p>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                {!isEditing && (
                  <div
                    className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                      isSavedFlash ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {onSaveSceneTemplate && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTriggerSaveScene(scene.id);
                        }}
                        className={`p-1 rounded hover:bg-slate-800 transition-colors ${
                          isSavedFlash
                            ? 'text-emerald-400'
                            : 'text-slate-400 hover:text-sky-300'
                        }`}
                        title={isSavedFlash ? 'Cena guardada!' : 'Guardar Cena na Biblioteca'}
                      >
                        {isSavedFlash ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <BookmarkPlus className="w-3 h-3" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startRename(scene);
                      }}
                      className="p-1 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800"
                      title="Renomear Cena"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateScene(scene.id);
                      }}
                      className="p-1 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800"
                      title="Duplicar Cena"
                    >
                      <Copy className="w-3 h-3" />
                    </button>

                    {scenes.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteScene(scene.id);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-400 rounded hover:bg-slate-800"
                        title="Excluir Cena"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Saved Scenes Library ("Guardadas") */
        <div className="flex-1 overflow-y-auto p-2 space-y-2">
          {onSaveSceneTemplate && cuedSceneId && (
            <button
              type="button"
              onClick={() => handleTriggerSaveScene(cuedSceneId)}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-[#151b26] hover:bg-neutral-800 border border-neutral-700 text-sky-300 text-[11px] font-semibold transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Guardar Cena Atual (PVW)</span>
            </button>
          )}

          {savedScenes.length === 0 ? (
            <div className="text-center py-6 px-3 rounded-lg border border-dashed border-neutral-800 text-slate-500 text-[11px] space-y-1">
              <p className="font-medium text-slate-400">Nenhuma cena guardada ainda</p>
              <p className="text-[10px]">
                Clique no ícone de marcador em qualquer cena ou no botão acima para guardar cenas reutilizáveis entre perfis.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {savedScenes.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-2 rounded-lg bg-[#0b0e14] border border-neutral-800/80 hover:border-neutral-700/80 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-200 truncate">
                        {tpl.name}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 tabular-nums">
                        {tpl.scene.sources.length}{' '}
                        {tpl.scene.sources.length === 1 ? 'fonte' : 'fontes'} ·{' '}
                        {new Date(tpl.savedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadSavedScene?.(tpl.id);
                        setViewMode('active');
                      }}
                      className="flex-1 flex items-center justify-center gap-1 py-1 px-2 rounded bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold transition-colors"
                      title="Adicionar esta cena guardada ao estúdio"
                    >
                      <FolderOpen className="w-3 h-3" />
                      <span>Carregar</span>
                    </button>

                    {onUpdateSavedScene && (
                      <button
                        type="button"
                        onClick={() => onUpdateSavedScene(tpl.id)}
                        className="p-1 rounded bg-[#151b26] hover:bg-slate-800 border border-neutral-700/80 text-slate-300 hover:text-sky-300 transition-colors"
                        title="Atualizar com a cena atual em Preview"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                    )}

                    {onDeleteSavedScene && (
                      <button
                        type="button"
                        onClick={() => onDeleteSavedScene(tpl.id)}
                        className="p-1 rounded bg-[#151b26] hover:bg-rose-950/60 border border-neutral-700/80 text-slate-400 hover:text-rose-300 transition-colors"
                        title="Excluir cena guardada"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
