'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import ChatInterface from './components/ChatInterface';
import MapInterface from './components/MapInterface';
import Sidebar from './components/Sidebar';
import PlanView from './components/PlanView';
import { MessageSquare, Loader2, Map as MapIcon, Calendar as ListIcon, Compass, Globe, Navigation } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function Home() {
  const [trips, setTrips] = useState([]);
  const [activeFileId, setActiveFileId] = useState(null);
  const [mapCommands, setMapCommands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('map'); // 'map' or 'plan'
  const [activeMapSegment, setActiveMapSegment] = useState(null); // The segment to show on map
  const [mapVisible, setMapVisible] = useState(false); // Whether the map has ever been activated
  const [planningState, setPlanningState] = useState({ active: false, progress: 0, total: 0, message: '' });

  // Fetch initial data from Supabase
  useEffect(() => {
    async function fetchData() {
      try {
        const { data: folders, error: folderError } = await supabase
          .from('folders')
          .select(`
            *,
            itineraries (*)
          `)
          .order('created_at', { ascending: true });

        if (folderError) throw folderError;

        const mappedTrips = folders.map(f => ({
          ...f,
          files: (f.itineraries || []).sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        }));
        
        setTrips(mappedTrips);
        
        if (mappedTrips.length > 0 && mappedTrips[0].files.length > 0) {
          setActiveFileId(mappedTrips[0].files[0].id);
        }
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const activeFile = trips.flatMap(t => t.files).find(f => f.id === activeFileId);
  const activeFolder = trips.find(t => t.files.some(f => f.id === activeFileId));

  const handleCreateFolder = async () => {
    const name = prompt('Folder Name:');
    if (!name) return;
    
    try {
      const { data, error } = await supabase
        .from('folders')
        .insert([{ name }])
        .select()
        .single();

      if (error) throw error;
      setTrips([...trips, { ...data, files: [] }]);
    } catch (error) {
      alert('Error creating folder: ' + error.message);
    }
  };

  const handleCreateFile = async (folderId) => {
    const folder = trips.find(t => t.id === folderId);
    const dayNumber = (folder?.files?.length || 0) + 1;
    const name = `Day ${dayNumber}`;

    try {
      const { data, error } = await supabase
        .from('itineraries')
        .insert([{ folder_id: folderId, name, messages: [], map_commands: [] }])
        .select()
        .single();

      if (error) throw error;
      
      setTrips(trips.map(t => t.id === folderId ? {
        ...t,
        files: [...t.files, data]
      } : t));
      setActiveFileId(data.id);
    } catch (error) {
      alert('Error creating itinerary: ' + error.message);
    }
  };

  const activeFileIdRef = useRef(activeFileId);
  activeFileIdRef.current = activeFileId;

  const tripsRef = useRef(trips);
  tripsRef.current = trips;

  const handleUpdateChat = useCallback(async (newMessages, newMapCommands, suggestedTitle, updateMetadata, daysData, dayUpdate) => {
    const currentActiveFileId = activeFileIdRef.current;
    if (!currentActiveFileId) {
      // Create a new folder/trip if it's the first message
      const folderName = suggestedTitle || `Trip to ${updateMetadata?.start_point || 'Unknown'}`;

      try {
        const { data: folder, error: fError } = await supabase
          .from('folders')
          .insert([{ 
            name: folderName,
            start_point: updateMetadata?.start_point || null,
            duration: updateMetadata?.duration || null,
            status: updateMetadata?.status || 'onboarding'
          }])
          .select()
          .single();

        if (fError) throw fError;

        const { data: file, error: iError } = await supabase
          .from('itineraries')
          .insert([{
            folder_id: folder.id,
            name: `Setup`,
            messages: newMessages,
            map_commands: newMapCommands || []
          }])
          .select()
          .single();

        if (iError) throw iError;

        setTrips(prev => [...prev, { ...folder, files: [file] }]);
        setActiveFileId(file.id);
      } catch (error) {
        console.error('Error auto-creating trip with AI naming:', error);
      }
      return;
    }

    // Save the current chat messages to the active file
    setTrips(prev => prev.map(t => ({
      ...t,
      files: t.files.map(f => f.id === currentActiveFileId ? {
        ...f,
        messages: newMessages,
        map_commands: [...(f.map_commands || []), ...(newMapCommands || [])]
      } : f)
    })));

    try {
      const parentFolder = tripsRef.current.find(t => t.files.some(f => f.id === currentActiveFileId));
      if (!parentFolder) return;

      const currentFile = parentFolder.files.find(f => f.id === currentActiveFileId);
      const updatedMapCommands = [...(currentFile.map_commands || []), ...(newMapCommands || [])];

      const { error: iError } = await supabase
        .from('itineraries')
        .update({ 
          messages: newMessages,
          map_commands: updatedMapCommands 
        })
        .eq('id', currentActiveFileId);

      if (iError) throw iError;

      // Update folder metadata
      if (updateMetadata) {
        await supabase
          .from('folders')
          .update(updateMetadata)
          .eq('id', parentFolder.id);

        setTrips(prev => prev.map(t => 
          t.id === parentFolder.id ? { ...t, ...updateMetadata } : t
        ));
      }

      // ═══════════════════════════════════════════
      // DAY UPDATE: User edited a single day via chat
      // ═══════════════════════════════════════════
      if (dayUpdate && dayUpdate.dayNumber) {
        const updatedMessage = {
          role: 'assistant',
          content: dayUpdate.content,
          mapSegments: dayUpdate.mapSegments || []
        };

        // Replace the day file's messages with the updated content
        await supabase
          .from('itineraries')
          .update({ messages: [updatedMessage] })
          .eq('id', currentActiveFileId);

        setTrips(prev => prev.map(t => ({
          ...t,
          files: t.files.map(f => f.id === currentActiveFileId
            ? { ...f, messages: [updatedMessage] }
            : f
          )
        })));
        return;
      }

      // ═══════════════════════════════════════════
      // CORE FEATURE: Split AI "days" into separate files
      // ═══════════════════════════════════════════
      if (daysData && Array.isArray(daysData) && daysData.length > 0) {
        const totalDays = daysData.length;
        console.log(`Creating ${totalDays} day files...`);
        setPlanningState({ active: true, progress: 0, total: totalDays, message: 'Preparing your itinerary...' });

        // Small delay so the overlay renders before we start DB writes
        await new Promise(r => setTimeout(r, 400));

        const allInserted = [];
        for (let i = 0; i < daysData.length; i++) {
          const day = daysData[i];
          setPlanningState(prev => ({ ...prev, progress: i + 1, message: `Creating Day ${day.dayNumber}...` }));

          const { data: inserted, error: insertError } = await supabase
            .from('itineraries')
            .insert([{
              folder_id: parentFolder.id,
              name: `Day ${day.dayNumber}`,
              messages: [
                { role: 'assistant', content: day.content, mapSegments: day.mapSegments || [] }
              ],
              map_commands: []
            }])
            .select()
            .single();

          if (insertError) {
            console.error(`Error creating Day ${day.dayNumber}:`, insertError);
          } else if (inserted) {
            allInserted.push(inserted);
          }

          // Brief pause between inserts for visual progress
          await new Promise(r => setTimeout(r, 600));
        }

        if (allInserted.length > 0) {
          console.log(`Successfully created ${allInserted.length} day files!`);
          setPlanningState(prev => ({ ...prev, message: 'Finalizing...' }));
          await new Promise(r => setTimeout(r, 500));
          
          // Update local state with the new day files
          setTrips(prev => prev.map(t => 
            t.id === parentFolder.id 
              ? { ...t, files: [...t.files, ...allInserted] }
              : t
          ));

          // Switch the active view to Day 1
          const day1File = allInserted.find(f => f.name === 'Day 1');
          if (day1File) {
            setActiveFileId(day1File.id);
          }
        }

        setPlanningState({ active: false, progress: 0, total: 0, message: '' });
      }

      // Update suggested title
      if (suggestedTitle && parentFolder.name !== suggestedTitle) {
        await supabase.from('folders').update({ name: suggestedTitle }).eq('id', parentFolder.id);
        setTrips(prev => prev.map(t => 
          t.id === parentFolder.id ? { ...t, name: suggestedTitle } : t
        ));
      }
    } catch (error) {
      console.error('Error updating data:', error);
    }

    if (newMapCommands) {
      setMapCommands(newMapCommands);
    }
  }, []);

  // When a [SHOW MAP] button is clicked in the chat
  const handleShowMap = useCallback((segment) => {
    setMapVisible(true);
    setViewMode('map');
    setActiveMapSegment(segment);

    // Build map commands from the segment locations
    const commands = [
      { action: 'clearMarkers' },
      ...segment.locations.map(loc => ({
        action: 'addMarker',
        data: { lat: loc.lat, lng: loc.lng, title: loc.name }
      })),
    ];

    // If multiple locations, fit bounds; otherwise fly to the single location
    if (segment.locations.length === 1) {
      commands.push({
        action: 'flyTo',
        data: { lat: segment.locations[0].lat, lng: segment.locations[0].lng, zoom: 15 }
      });
    } else if (segment.locations.length > 1) {
      // Calculate bounds from all locations
      const lngs = segment.locations.map(l => l.lng);
      const lats = segment.locations.map(l => l.lat);
      commands.push({
        action: 'fitBounds',
        data: { 
          bounds: [
            [Math.min(...lngs), Math.min(...lats)],  // southwest
            [Math.max(...lngs), Math.max(...lats)]    // northeast
          ]
        }
      });
    }

    setMapCommands(commands);
  }, []);

  const handleDeleteItem = async (folderId, fileId = null) => {
    const isFolder = !fileId;

    try {
      if (isFolder) {
        const { error: fError } = await supabase
          .from('folders')
          .delete()
          .eq('id', folderId);
        if (fError) throw fError;
        setTrips(trips.filter(t => t.id !== folderId));
        setActiveFileId(null);
      } else {
        const { error: iError } = await supabase
          .from('itineraries')
          .delete()
          .eq('id', fileId);
        if (iError) throw iError;
        setTrips(trips.map(t => t.id === folderId ? {
          ...t,
          files: t.files.filter(f => f.id !== fileId)
        } : t));
        if (activeFileId === fileId) setActiveFileId(null);
      }
    } catch (error) {
      alert('Error deleting item: ' + error.message);
    }
  };

  const handleSelectFile = (id) => {
    setActiveFileId(id);
    if (id === null) {
      setMapVisible(false);
      setMapCommands([]);
      setActiveMapSegment(null);
    }
  };

  if (loading) {
    return (
      <main className="flex h-screen w-full items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 text-emerald-500 animate-spin" />
          <p className="text-slate-500 font-medium">Initializing Spatial Engine...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-screen w-full overflow-hidden bg-slate-50 dark:bg-slate-950 relative">
      {/* Planning Overlay */}
      {planningState.active && (
        <div className="absolute inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 shadow-2xl border border-emerald-200 dark:border-emerald-800 max-w-md w-full mx-4 text-center">
            <div className="relative w-20 h-20 mx-auto mb-6">
              <div className="absolute inset-0 rounded-2xl bg-emerald-100 dark:bg-emerald-900/50 animate-ping opacity-40"></div>
              <div className="relative w-20 h-20 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-xl shadow-emerald-500/30">
                <ListIcon size={32} className="text-white" />
              </div>
            </div>
            
            <h2 className="text-xl font-extrabold text-slate-800 dark:text-white mb-2">
              Building Your Itinerary
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">
              {planningState.message}
            </p>

            {/* Progress bar */}
            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-3 mb-4 overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 rounded-full transition-all duration-500 ease-out"
                style={{ width: `${planningState.total > 0 ? (planningState.progress / planningState.total) * 100 : 0}%` }}
              ></div>
            </div>

            {/* Day indicators */}
            <div className="flex justify-center gap-3">
              {Array.from({ length: planningState.total }, (_, i) => (
                <div key={i} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all duration-300 ${
                  i < planningState.progress 
                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 scale-105' 
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                }`}>
                  {i < planningState.progress ? '✓' : '○'} Day {i + 1}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <Sidebar 
        trips={trips} 
        activeFileId={activeFileId} 
        onSelectFile={handleSelectFile}
        onCreateFolder={handleCreateFolder}
        onCreateFile={handleCreateFile}
        onDeleteItem={handleDeleteItem}
      />
      
      <div className="flex-1 flex min-w-0">
        <div className="w-[450px] border-r border-slate-200 dark:border-slate-800 flex flex-col bg-white dark:bg-slate-900 shadow-xl z-10">
          <ChatInterface 
            initialMessages={activeFile?.messages || []}
            metadata={{
              start_point: activeFolder?.start_point || null,
              duration: activeFolder?.duration || null,
              status: activeFolder?.status || 'onboarding',
              editing_day: activeFile?.name?.startsWith('Day ') ? parseInt(activeFile.name.replace('Day ', '')) : null
            }}
            onUpdateChat={handleUpdateChat}
            onMapCommands={setMapCommands}
            onShowMap={handleShowMap}
          />
        </div>

        <div className="flex-1 relative flex flex-col">
          {mapVisible && (
            <div className="absolute top-4 right-4 z-20 flex bg-white/90 dark:bg-slate-900/90 backdrop-blur-md p-1 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setViewMode('map')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                  viewMode === 'map' 
                    ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' 
                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <MapIcon size={16} /> Map
              </button>
              <button
                onClick={() => setViewMode('plan')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                  viewMode === 'plan' 
                    ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' 
                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <ListIcon size={16} /> Plan
              </button>
            </div>
          )}

          {/* Active map segment label */}
          {mapVisible && activeMapSegment && viewMode === 'map' && (
            <div className="absolute top-4 left-4 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-2.5 rounded-2xl shadow-2xl border border-emerald-200 dark:border-emerald-800 flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-500 flex items-center justify-center shadow-md">
                <Navigation size={14} className="text-white" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">Viewing</div>
                <div className="text-sm font-bold text-slate-800 dark:text-white leading-tight">{activeMapSegment.label}</div>
              </div>
              <div className="text-[10px] text-slate-400 ml-2 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-full">
                {activeMapSegment.locations?.length || 0} pin{activeMapSegment.locations?.length !== 1 ? 's' : ''}
              </div>
            </div>
          )}

          <div className="flex-1">
            {!mapVisible ? (
              /* Welcome / idle state — no map loaded yet */
              <div className="h-full flex flex-col items-center justify-center p-12 text-center bg-gradient-to-br from-slate-50 via-emerald-50/30 to-teal-50/20 dark:from-slate-950 dark:via-emerald-950/10 dark:to-slate-950">
                <div className="relative mb-8">
                  <div className="w-28 h-28 bg-emerald-100/80 dark:bg-emerald-900/30 rounded-3xl flex items-center justify-center rotate-6 shadow-lg">
                    <Globe size={56} className="text-emerald-500/40" />
                  </div>
                  <div className="absolute -bottom-2 -right-2 w-16 h-16 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center -rotate-12 shadow-xl border border-emerald-100 dark:border-emerald-800">
                    <Compass size={28} className="text-emerald-500" />
                  </div>
                </div>
                <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white mb-2 tracking-tight">
                  Map Awaiting Your Journey
                </h2>
                <p className="text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed mb-6">
                  Chat with the Spatial Architect to build your itinerary. Click <strong className="text-emerald-600 dark:text-emerald-400">📍 Show on Map</strong> in any plan to explore locations.
                </p>
                <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-600">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
                  <span className="uppercase tracking-widest font-medium">Powered by Grab Maps</span>
                </div>
              </div>
            ) : viewMode === 'map' ? (
              <MapInterface mapCommands={mapCommands} onMapCommands={setMapCommands} />
            ) : (
              <PlanView 
                itinerary={activeFile?.messages?.filter(m => m.role === 'assistant').slice(-1)[0]?.itinerary || []} 
                title={activeFile?.name || 'Your Plan'}
              />
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
