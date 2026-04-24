'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

// GrabMaps authenticated style approach (SKILL.md §2.8)
// Fetch the style document with Bearer auth, then pass the JSON to MapLibre.
const GRAB_API_KEY = process.env.NEXT_PUBLIC_GRAB_API_KEY;
const STYLE_URL = 'https://maps.grab.com/api/style.json';

export default function MapInterface({ mapCommands, onMapCommands }) {
  const mapContainer = useRef(null);
  const map = useRef(null);
  const markers = useRef([]);
  const initStarted = useRef(false);
  const lastProcessedCommandIndex = useRef(-1);
  const [isLoaded, setIsLoaded] = useState(false);
  const [initError, setInitError] = useState(null);
  const [statusText, setStatusText] = useState('Loading GrabMaps style...');

  useEffect(() => {
    if (map.current || initStarted.current) return;
    if (!mapContainer.current) return;
    initStarted.current = true;

    async function initMap() {
      try {
        if (!GRAB_API_KEY) {
          throw new Error('NEXT_PUBLIC_GRAB_API_KEY is not set');
        }

        // Step 1: Fetch the GrabMaps style with Bearer auth (SKILL.md §2.8)
        setStatusText('Fetching GrabMaps tiles...');
        console.log('Fetching GrabMaps style from:', STYLE_URL);
        
        const styleResponse = await fetch(STYLE_URL, {
          headers: { 'Authorization': `Bearer ${GRAB_API_KEY}` }
        });
        
        if (!styleResponse.ok) {
          throw new Error(`Failed to fetch style: ${styleResponse.status} ${styleResponse.statusText}`);
        }
        
        const style = await styleResponse.json();
        console.log('GrabMaps style loaded successfully');

        // Step 2: Create MapLibre map with the Grab style object
        setStatusText('Rendering map...');
        
        map.current = new maplibregl.Map({
          container: mapContainer.current,
          style: style,
          center: [100.5018, 13.7563], // Bangkok default
          zoom: 12,
          attributionControl: true,
          // transformRequest to add auth to tile/sprite/glyph requests
          transformRequest: (url) => {
            if (url.startsWith('https://maps.grab.com')) {
              return {
                url,
                headers: { 'Authorization': `Bearer ${GRAB_API_KEY}` }
              };
            }
          }
        });

        // Add navigation controls
        map.current.addControl(new maplibregl.NavigationControl(), 'bottom-right');

        map.current.on('load', () => {
          setIsLoaded(true);
          console.log('✅ GrabMaps + MapLibre fully loaded');
        });

        map.current.on('error', (e) => {
          console.error('Map error:', e.error || e);
        });

      } catch (error) {
        console.error('Error initializing GrabMaps:', error);
        setInitError(error.message);
        initStarted.current = false;
      }
    }

    initMap();

    return () => {
      if (map.current) {
        map.current.remove();
        map.current = null;
        initStarted.current = false;
      }
    };
  }, []);

  // Track the previous commands array reference so we can detect full replacements
  const prevCommandsRef = useRef(null);

  // Handle commands (markers, flyTo, routes)
  useEffect(() => {
    if (!map.current || !isLoaded || !mapCommands.length) return;

    const executeCommand = (command) => {
      try {
        switch (command.action) {
          case 'addMarker': {
            const el = document.createElement('div');
            el.className = 'grab-marker';
            el.style.cssText = `
              width: 32px; height: 32px;
              background: #10b981;
              border: 3px solid white;
              border-radius: 50%;
              box-shadow: 0 2px 8px rgba(16, 185, 129, 0.4);
              cursor: pointer;
              transition: transform 0.2s;
            `;
            el.addEventListener('mouseenter', () => { el.style.transform = 'scale(1.2)'; });
            el.addEventListener('mouseleave', () => { el.style.transform = 'scale(1)'; });

            const marker = new maplibregl.Marker({ element: el })
              .setLngLat([command.data.lng, command.data.lat])
              .setPopup(
                new maplibregl.Popup({ offset: 25, closeButton: false })
                  .setHTML(`
                    <div style="font-family:system-ui;padding:6px 10px;">
                      <strong style="font-size:13px;color:#064e3b;">${command.data.title}</strong>
                    </div>
                  `)
              )
              .addTo(map.current);
            
            // Auto-open popup
            marker.togglePopup();
            markers.current.push(marker);
            break;
          }
          
          case 'flyTo':
            map.current.flyTo({
              center: [command.data.lng, command.data.lat],
              zoom: command.data.zoom || 15,
              essential: true,
              duration: 2000
            });
            break;
          
          case 'fitBounds': {
            if (command.data.bounds && command.data.bounds.length === 2) {
              map.current.fitBounds(command.data.bounds, {
                padding: 60,
                duration: 2000
              });
            }
            break;
          }
          
          case 'addRoute': {
            const sourceId = `route-${Date.now()}`;
            map.current.addSource(sourceId, {
              type: 'geojson',
              data: command.data.geometry
            });
            map.current.addLayer({
              id: sourceId,
              type: 'line',
              source: sourceId,
              layout: { 'line-join': 'round', 'line-cap': 'round' },
              paint: { 'line-color': '#10b981', 'line-width': 5, 'line-opacity': 0.8 }
            });
            break;
          }
          
          case 'clearMarkers':
            markers.current.forEach(m => m.remove());
            markers.current = [];
            // Also clear any route layers
            if (map.current.getStyle()) {
              const layers = map.current.getStyle().layers || [];
              layers.forEach(layer => {
                if (layer.id.startsWith('route-')) {
                  map.current.removeLayer(layer.id);
                  map.current.removeSource(layer.id);
                }
              });
            }
            break;
        }
      } catch (err) {
        console.error('Error executing map command:', command.action, err);
      }
    };

    // If the commands array is a new reference (user clicked a different segment),
    // reset and process ALL commands from scratch.
    if (mapCommands !== prevCommandsRef.current) {
      prevCommandsRef.current = mapCommands;
      lastProcessedCommandIndex.current = -1;
    }

    const startIndex = lastProcessedCommandIndex.current + 1;
    for (let i = startIndex; i < mapCommands.length; i++) {
      executeCommand(mapCommands[i]);
    }
    lastProcessedCommandIndex.current = mapCommands.length - 1;
  }, [mapCommands, isLoaded]);

  return (
    <div className="flex-1 relative" style={{ minHeight: '100%' }}>
      <div 
        ref={mapContainer} 
        className="w-full h-full bg-slate-100 dark:bg-slate-900" 
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} 
      />
      
      {!isLoaded && !initError && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-slate-950/60 backdrop-blur-sm z-20">
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-emerald-700 dark:text-emerald-400 font-medium">Initializing Grab Maps...</p>
            <p className="text-xs text-slate-400">{statusText}</p>
          </div>
        </div>
      )}

      {initError && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/80 dark:bg-slate-950/80 z-20">
          <div className="flex flex-col items-center gap-3 max-w-sm text-center">
            <div className="w-12 h-12 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center">
              <span className="text-2xl">⚠️</span>
            </div>
            <p className="text-red-600 dark:text-red-400 font-medium">Map failed to load</p>
            <p className="text-xs text-slate-500">{initError}</p>
            <button 
              onClick={() => { 
                setInitError(null); 
                initStarted.current = false; 
                // Force re-mount by updating state
                setStatusText('Retrying...');
              }}
              className="px-4 py-2 bg-emerald-500 text-white rounded-xl text-sm font-bold hover:bg-emerald-600 transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
