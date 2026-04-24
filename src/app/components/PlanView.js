'use client';

import { Clock, MapPin, Navigation, Info, Calendar } from 'lucide-react';

export default function PlanView({ itinerary = [], title = 'Daily Itinerary' }) {
  if (!itinerary || itinerary.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-12 text-center bg-slate-50 dark:bg-slate-950">
        <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-900/30 rounded-full flex items-center justify-center mb-6">
          <Calendar size={40} className="text-emerald-500" />
        </div>
        <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">No Plan Details Yet</h3>
        <p className="text-slate-500 mt-2 max-w-xs">Start chatting with the Spatial Architect to build your detailed travel timetable.</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-white dark:bg-slate-950 p-8">
      <div className="max-w-3xl mx-auto">
        <header className="mb-12 border-b border-slate-100 dark:border-slate-800 pb-8">
          <div className="flex items-center gap-2 mb-2 text-emerald-500 font-bold uppercase tracking-widest text-xs">
            <Navigation size={14} />
            <span>Smart Itinerary</span>
          </div>
          <h1 className="text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">{title}</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-2 text-lg">Your curated spatial journey through Southeast Asia.</p>
        </header>

        <div className="relative space-y-0">
          {/* Vertical Line */}
          <div className="absolute left-[19px] top-4 bottom-4 w-0.5 bg-gradient-to-b from-emerald-500 to-emerald-100 dark:from-emerald-600 dark:to-slate-800 hidden sm:block"></div>

          {itinerary.map((item, index) => (
            <div key={index} className="relative pl-0 sm:pl-12 pb-12 last:pb-0 group">
              {/* Timeline Dot */}
              <div className="absolute left-0 top-1 w-10 h-10 bg-white dark:bg-slate-900 border-4 border-emerald-500 rounded-full z-10 hidden sm:flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">{index + 1}</span>
              </div>

              <div className="bg-slate-50 dark:bg-slate-900/50 rounded-3xl p-6 border border-slate-100 dark:border-slate-800 hover:border-emerald-200 dark:hover:border-emerald-800 transition-all hover:shadow-xl hover:shadow-emerald-500/5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="bg-emerald-500 text-white p-2 rounded-xl">
                      <Clock size={18} />
                    </div>
                    <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{item.time}</span>
                  </div>
                  {item.duration && (
                    <div className="flex items-center gap-2 px-3 py-1 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 rounded-full text-xs font-bold border border-emerald-100 dark:border-emerald-800">
                      <Navigation size={12} />
                      {item.duration} {item.distance && `(${item.distance})`}
                    </div>
                  )}
                </div>

                <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2">{item.name}</h2>
                <div className="flex items-start gap-2 text-slate-500 dark:text-slate-400 mb-4">
                  <MapPin size={16} className="mt-1 flex-shrink-0 text-emerald-500" />
                  <span className="text-sm italic">Verified by Grab Maps Location Services</span>
                </div>

                <div className="bg-white dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-700">
                  <div className="flex items-start gap-3">
                    <div className="mt-1">
                      <Info size={16} className="text-slate-400" />
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed italic font-serif text-lg">
                      "{item.description}"
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
