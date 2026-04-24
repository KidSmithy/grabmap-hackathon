'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { MapPin, Navigation, ChevronRight } from 'lucide-react';

export default function ChatInterface({ onMapCommands, onShowMap, initialMessages = [], onUpdateChat, metadata = {} }) {
  const [messages, setMessages] = useState(initialMessages.length > 0 ? initialMessages : [
    {
      role: 'assistant',
      content: "Hello! I am your Spatial Itinerary Architect.\n\nTo begin our journey, could you tell me the **name or exact address** of your starting point (like your hotel)?",
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Sync messages ONLY when a genuinely different file is selected
  const lastSyncedRef = useRef(null);
  useEffect(() => {
    if (initialMessages && initialMessages.length > 0) {
      const firstMsgContent = initialMessages[0]?.content;
      if (lastSyncedRef.current !== firstMsgContent) {
        lastSyncedRef.current = firstMsgContent;
        setMessages(initialMessages);
      }
    } else if (initialMessages && initialMessages.length === 0) {
      // Reset to welcome message if no messages (New Adventure)
      lastSyncedRef.current = null;
      setMessages([
        {
          role: 'assistant',
          content: "Hello! I am your Spatial Itinerary Architect.\n\nTo begin our journey, could you tell me the **name or exact address** of your starting point (like your hotel)?",
        },
      ]);
    }
  }, [initialMessages]);

  // Parse content with [MAP:N] tokens into renderable segments
  const renderContent = useCallback((content, mapSegments) => {
    if (!content) return null;
    
    // Split content on [MAP:N] tokens
    const parts = content.split(/\[MAP:(\d+)\]/g);
    
    if (parts.length === 1) {
      // No map tokens found — render as plain text with markdown-lite formatting
      return <span>{formatText(content)}</span>;
    }

    const elements = [];
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 0) {
        // Text segment
        if (parts[i]) {
          elements.push(<span key={`text-${i}`}>{formatText(parts[i])}</span>);
        }
      } else {
        // Map segment ID
        const segmentId = parseInt(parts[i]);
        const segment = mapSegments?.find(s => s.id === segmentId);
        
        // Determine travel mode icon
        const modeIcon = segment?.travelMode === 'walking' ? '🚶' 
          : segment?.travelMode === 'transit' ? '🚇' 
          : '🚗';
        const travelTime = segment?.travelTime || '';
        const fromName = segment?.from?.name || '';
        const toName = segment?.to?.name || '';

        elements.push(
          <button
            key={`map-${segmentId}`}
            onClick={() => {
              if (segment && onShowMap) {
                onShowMap(segment);
              }
            }}
            className="group flex flex-col items-center my-3 w-full cursor-pointer active:scale-[0.98] transition-transform duration-150"
          >
            {/* Route connector card */}
            <div className="w-full flex items-center gap-0">
              {/* Left dot & line */}
              <div className="flex flex-col items-center flex-shrink-0">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-emerald-100 dark:ring-emerald-900"></div>
                <div className="w-0.5 h-4 bg-gradient-to-b from-emerald-400 to-emerald-300 dark:from-emerald-500 dark:to-emerald-600"></div>
              </div>

              {/* Travel info card */}
              <div className="flex-1 mx-2 px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-900/30 dark:to-teal-900/20 border border-emerald-200/60 dark:border-emerald-700/40 group-hover:border-emerald-400 dark:group-hover:border-emerald-500 group-hover:shadow-lg group-hover:shadow-emerald-500/10 transition-all duration-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-base">{modeIcon}</span>
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      {travelTime || 'Show route'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-6 h-6 rounded-md bg-emerald-500 flex items-center justify-center shadow-sm shadow-emerald-500/20 group-hover:scale-110 transition-transform">
                      <Navigation size={11} className="text-white" />
                    </div>
                    <ChevronRight size={14} className="text-emerald-400 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
                {(fromName || toName) && (
                  <div className="text-[10px] text-emerald-600/60 dark:text-emerald-400/50 mt-1 truncate">
                    {fromName} → {toName}
                  </div>
                )}
              </div>

              {/* Right dot & line */}
              <div className="flex flex-col items-center flex-shrink-0">
                <div className="w-0.5 h-4 bg-gradient-to-b from-emerald-300 to-emerald-400 dark:from-emerald-600 dark:to-emerald-500"></div>
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-emerald-100 dark:ring-emerald-900"></div>
              </div>
            </div>
          </button>
        );
      }
    }
    
    return <>{elements}</>;
  }, [onShowMap]);

  // Simple markdown-lite formatter for bold text
  const formatText = (text) => {
    if (!text) return text;
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-bold">{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = { role: 'user', content: input };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    onUpdateChat(nextMessages);
    setInput('');
    setIsLoading(true);

    try {
      console.log('API Request sent. Waiting for response...');
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          messages: [...messages, userMessage],
          metadata: metadata 
        }),
      });

      const data = await response.json();
      console.log('API Response received:', data);

      if (data.error) {
        console.warn('API returned an error:', data.error);
        const errorMsg = { role: 'assistant', content: 'Sorry, I encountered an error: ' + data.error };
        setMessages((prev) => {
          const next = [...prev, errorMsg];
          onUpdateChat(next);
          return next;
        });
      } else {
        // Fallback: If AI gets creative with JSON keys, stringify the whole thing so the user sees something
        let content = data.content || data.text || data.message;
        if (!content && data) {
          const { mapCommands, itinerary, updateMetadata, suggestedTitle, mapSegments, ...rest } = data;
          content = Object.keys(rest).length > 0 ? JSON.stringify(rest, null, 2) : "I've processed your request.";
        }

        // Append suggestions if they exist but were missed in content
        if (data.suggestions && Array.isArray(data.suggestions)) {
          content += "\n\nSuggestions:\n" + data.suggestions.map(s => `• ${s}`).join('\n');
        }

        const assistantMsg = { 
          role: 'assistant', 
          content, 
          itinerary: data.itinerary,
          mapSegments: data.mapSegments || []
        };
        
        const finalMessages = [...messages, userMessage, assistantMsg];
        setMessages(finalMessages);
        
        // Pass the updated array up to the parent (Home)
        // 5th argument: daysData — if the AI returned a per-day breakdown
        // 6th argument: dayUpdate — if the AI updated a single day
        onUpdateChat(finalMessages, data.mapCommands, data.suggestedTitle, data.updateMetadata, data.days || null, data.dayUpdate || null);
        
        if (data.mapCommands) {
          onMapCommands(data.mapCommands);
        }
      }
    } catch (error) {
      console.error('Frontend Chat Error:', error);
      const errorMsg = { role: 'assistant', content: 'Sorry, something went wrong.' };
      const finalMessages = [...messages, userMessage, errorMsg];
      setMessages(finalMessages);
      onUpdateChat(finalMessages);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white/50 dark:bg-slate-900/50">
      <div className="p-4 border-b border-emerald-100 dark:border-emerald-900 bg-emerald-500 text-white flex items-center justify-between shadow-md z-10">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-white/20 backdrop-blur-md rounded-lg flex items-center justify-center border border-white/30">
            <span className="text-white font-bold">G</span>
          </div>
          <div>
            <h1 className="font-bold text-base leading-tight">Spatial Architect</h1>
            <div className="flex items-center gap-1">
              <div className="w-1.5 h-1.5 bg-emerald-300 rounded-full animate-pulse"></div>
              <span className="text-[10px] text-emerald-100 uppercase tracking-widest font-medium">Grab Maps Online</span>
            </div>
          </div>
        </div>
        <button 
          onClick={() => setMessages([{ role: 'assistant', content: 'Hello! Ready for a new adventure? What is the name or exact address of your starting point?' }])}
          className="text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg border border-white/20 transition-colors flex items-center gap-1.5"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path d="M3 3v5h5"></path></svg>
          Reset
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] p-3 rounded-2xl shadow-sm ${
                msg.role === 'user'
                  ? 'bg-emerald-500 text-white rounded-tr-none'
                  : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-tl-none border border-emerald-50 dark:border-slate-700'
              }`}
            >
              <div className="text-sm whitespace-pre-wrap">
                {msg.role === 'assistant' && msg.mapSegments?.length > 0
                  ? renderContent(msg.content, msg.mapSegments)
                  : formatText(msg.content)
                }
              </div>
              
              {Array.isArray(msg.itinerary) && msg.itinerary.length > 0 && (
                <div className="mt-3 space-y-2">
                  {msg.itinerary.map((item, idx) => (
                    <div 
                      key={idx}
                      className="group p-3 bg-white dark:bg-slate-800 rounded-xl border border-emerald-100 dark:border-slate-700 cursor-pointer hover:border-emerald-500 dark:hover:border-emerald-500 transition-all shadow-sm hover:shadow-md"
                      onClick={() => onMapCommands([{ action: 'flyTo', data: { ...item.location, zoom: 16 } }])}
                    >
                      <div className="flex justify-between items-start mb-1">
                        <div className="font-bold text-[10px] text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/50 px-2 py-0.5 rounded-full uppercase tracking-tighter">
                          {item.time}
                        </div>
                        {(item.distance || item.duration) && (
                          <div className="text-[10px] text-slate-400 font-medium italic">
                            {item.distance} • {item.duration}
                          </div>
                        )}
                      </div>
                      <div className="text-sm font-bold text-slate-800 dark:text-slate-100 group-hover:text-emerald-600 transition-colors">{item.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{item.description}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white dark:bg-slate-800 p-3 rounded-2xl rounded-tl-none shadow-sm border border-emerald-50 dark:border-slate-700 animate-pulse">
              <div className="flex gap-1">
                <div className="w-2 h-2 bg-emerald-400 rounded-full"></div>
                <div className="w-2 h-2 bg-emerald-400 rounded-full animation-delay-200"></div>
                <div className="w-2 h-2 bg-emerald-400 rounded-full animation-delay-400"></div>
              </div>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={sendMessage} className="p-4 border-t border-emerald-100 dark:border-emerald-900 bg-white/80 dark:bg-slate-900/80">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={metadata?.editing_day ? `Describe your Day ${metadata.editing_day} plans...` : "Type your travel plans..."}
            className="flex-1 p-3 rounded-xl border border-emerald-100 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="p-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl transition-colors disabled:opacity-50"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
          </button>
        </div>
      </form>
    </div>
  );
}
