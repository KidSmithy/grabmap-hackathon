'use client';

import { useState } from 'react';
import { FolderPlus, FilePlus, ChevronRight, ChevronDown, Map, MessageSquare, Trash2, Folder, Plus } from 'lucide-react';

export default function Sidebar({ trips, activeFileId, onSelectFile, onCreateFolder, onCreateFile, onDeleteItem }) {
  const [expandedFolders, setExpandedFolders] = useState(new Set(['root']));

  const toggleFolder = (id) => {
    const next = new Set(expandedFolders);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpandedFolders(next);
  };

  return (
    <div className="w-64 h-full bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col font-sans">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-4 bg-white dark:bg-slate-900/50">
        <button 
          onClick={() => onSelectFile(null)}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl transition-all shadow-lg hover:shadow-emerald-500/20 font-bold text-sm"
        >
          <Plus size={18} /> New Adventure
        </button>
        <div className="flex items-center justify-between">
          <h2 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Explorer</h2>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {trips.map((folder) => (
          <div key={folder.id} className="space-y-1">
            <div 
              className="flex items-center gap-1 p-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-md cursor-pointer group"
              onClick={() => toggleFolder(folder.id)}
            >
              {expandedFolders.has(folder.id) ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
              <Folder size={16} className="text-emerald-500 fill-emerald-500/20" />
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300 flex-1 truncate">{folder.name}</span>
              <button 
                onClick={(e) => { e.stopPropagation(); onCreateFile(folder.id); }}
                className="p-1 hover:bg-emerald-500 hover:text-white rounded transition-all ml-auto text-emerald-600 dark:text-emerald-400"
                title="Add Day"
              >
                <FilePlus size={14} />
              </button>
              <button 
                onClick={(e) => { e.stopPropagation(); onDeleteItem(folder.id); }}
                className="p-1 hover:bg-red-500 hover:text-white rounded transition-all text-red-500"
                title="Delete Trip"
              >
                <Trash2 size={14} />
              </button>
            </div>

            {expandedFolders.has(folder.id) && (
              <div className="ml-4 space-y-1 border-l border-slate-200 dark:border-slate-800 pl-2">
                {folder.files.map((file) => (
                  <div 
                    key={file.id}
                    className={`flex items-center gap-2 p-1.5 rounded-md cursor-pointer transition-all group ${
                      activeFileId === file.id 
                        ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' 
                        : 'hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                    onClick={() => onSelectFile(file.id)}
                  >
                    <MessageSquare size={14} />
                    <span className="text-sm flex-1 truncate">{file.name}</span>
                    <button 
                      onClick={(e) => { e.stopPropagation(); onDeleteItem(folder.id, file.id); }}
                      className="p-1 hover:text-red-500 text-red-400 transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                {folder.files.length === 0 && (
                  <div className="text-[10px] text-slate-400 italic p-1.5">No itineraries yet</div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-emerald-500 text-white">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center border border-white/30">
            <Map size={18} />
          </div>
          <div>
            <div className="text-[10px] opacity-70 font-medium uppercase tracking-tighter">Powered by</div>
            <div className="text-sm font-bold leading-none">Grab Maps</div>
          </div>
        </div>
      </div>
    </div>
  );
}
