'use client';

import { useState, useEffect } from 'react';

interface ScheduleTime {
  hour: number;
  minute: number;
  days_of_week: number[];
}

interface AutomationSchedule {
  id: string;
  job_name: string;
  enabled: boolean;
  schedule_times: ScheduleTime[];
  jitter_enabled: boolean;
  jitter_min_seconds: number;
  jitter_max_seconds: number;
  batch_size: number;
  last_run_at: string | null;
  total_runs: number;
  updated_at: string;
}

interface ScheduleControlProps {
  jobName:
    | 'trending_fetch'
    | 'content_generation'
    | 'process_queue'
    | 'autopost'
    | 'facebook_page_creation';
}

const JOB_LABELS = {
  trending_fetch: {
    title: 'Trending Topics Fetch',
    description: 'Fetch and score trending topics from all sources',
    icon: '🔥',
  },
  content_generation: {
    title: 'Content Generation Queue',
    description: 'Queue trending topics for content generation',
    icon: '📝',
  },
  process_queue: {
    title: 'Queue Processor',
    description: 'Process queue items with Grok 4.20 & FLUX.2 (Cloudflare Worker)',
    icon: '⚡',
  },
  autopost: {
    title: 'Autoposting Schedule',
    description: 'Dynamically paced across 6:00 AM ET – 10:00 PM PT',
    icon: '📤',
  },
  facebook_page_creation: {
    title: 'Facebook Page Creation',
    description: 'Automatically create new Facebook pages',
    icon: '📄',
  },
};

export function ScheduleControl({ jobName }: ScheduleControlProps) {
  const [schedule, setSchedule] = useState<AutomationSchedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAllSlots, setShowAllSlots] = useState(false);

  // Form state
  const [enabled, setEnabled] = useState(false);
  const [scheduleTimes, setScheduleTimes] = useState<ScheduleTime[]>([
    { hour: 20, minute: 0, days_of_week: [0, 1, 2, 3, 4, 5, 6] },
  ]);
  const [jitterEnabled, setJitterEnabled] = useState(true);
  const [jitterMinutes, setJitterMinutes] = useState(5);
  const [batchSize, setBatchSize] = useState(5);

  const jobConfig = JOB_LABELS[jobName];

  useEffect(() => {
    fetchSchedule();
  }, [jobName]);

  const fetchSchedule = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(
        `/api/automation/schedule?job_name=${jobName}`
      );
      if (!response.ok) throw new Error('Failed to fetch schedule');

      const data = await response.json();
      setSchedule(data);

      // Parse schedule_times
      if (data.schedule_times && data.schedule_times.length > 0) {
        setScheduleTimes(data.schedule_times);
      }

      setEnabled(data.enabled);
      setJitterEnabled(data.jitter_enabled);
      setJitterMinutes(Math.abs(data.jitter_max_seconds) / 60);
      setBatchSize(data.batch_size);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const saveSchedule = async (
    overrides: Partial<{ enabled: boolean }> = {}
  ) => {
    try {
      setSaving(true);
      setError(null);

      const response = await fetch('/api/automation/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_name: jobName,
          enabled: overrides.enabled ?? enabled,
          schedule_times: scheduleTimes,
          jitter_enabled: jitterEnabled,
          jitter_min_seconds: jitterEnabled ? -jitterMinutes * 60 : 0,
          jitter_max_seconds: jitterEnabled ? jitterMinutes * 60 : 0,
          batch_size: batchSize,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update schedule');
      }

      await fetchSchedule(); // Refresh
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    try {
      await saveSchedule();
    } catch {
      // Error already set in saveSchedule
    }
  };

  const addTimeSlot = () => {
    setScheduleTimes([
      ...scheduleTimes,
      { hour: 12, minute: 0, days_of_week: [0, 1, 2, 3, 4, 5, 6] },
    ]);
  };

  const removeTimeSlot = (index: number) => {
    if (scheduleTimes.length > 1) {
      setScheduleTimes(scheduleTimes.filter((_, i) => i !== index));
    }
  };

  const updateTimeSlot = (index: number, updates: Partial<ScheduleTime>) => {
    setScheduleTimes(
      scheduleTimes.map((time, i) =>
        i === index ? { ...time, ...updates } : time
      )
    );
  };

  const toggleDay = (timeIndex: number, day: number) => {
    const time = scheduleTimes[timeIndex];
    const newDays = time.days_of_week.includes(day)
      ? time.days_of_week.filter(d => d !== day)
      : [...time.days_of_week, day].sort();

    updateTimeSlot(timeIndex, { days_of_week: newDays });
  };

  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Convert UTC time to local time string
  const getLocalTimeString = (utcHour: number, utcMinute: number): string => {
    const now = new Date();
    const utcDate = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        utcHour,
        utcMinute
      )
    );

    return utcDate.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  if (loading) {
    return (
      <div className="bg-white/80 backdrop-blur-sm p-6 rounded-2xl shadow-lg border border-gray-200">
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-1/2 mb-4"></div>
          <div className="h-4 bg-gray-200 rounded w-3/4"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white/80 backdrop-blur-sm p-6 rounded-2xl shadow-lg border border-gray-200 hover:border-purple-300 transition-all duration-300">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-2xl">{jobConfig.icon}</span>
            <h3 className="text-xl font-bold text-gray-900">
              {jobConfig.title}
            </h3>
          </div>
          <p className="text-sm text-gray-600">{jobConfig.description}</p>
        </div>

        {/* Enable/Disable Toggle */}
        <button
          onClick={async () => {
            const newEnabled = !enabled;
            setEnabled(newEnabled);
            try {
              await saveSchedule({ enabled: newEnabled });
            } catch {
              setEnabled(!newEnabled);
            }
          }}
          disabled={saving}
          className={`px-4 py-2 rounded-lg font-bold transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed ${
            enabled
              ? 'bg-green-500 text-white hover:bg-green-600'
              : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
          }`}
        >
          {enabled ? 'Enabled' : 'Disabled'}
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Schedule Configuration */}
      <div className="space-y-6">
        {jobName === 'autopost' ? (
          <div className="p-4 bg-purple-50 rounded-xl border border-purple-200 text-sm text-purple-900">
            <div className="font-bold mb-1">
              Dynamic US Waking Window (6:00 AM ET – 10:00 PM PT)
            </div>
            <p className="text-purple-800">
              {batchSize <= 114
                ? `Posts ~1 item every ${Math.round(1140 / Math.max(1, batchSize))} minutes (${batchSize} posts/day across 19 hours).`
                : `Posts ${Math.ceil(batchSize / 114)} items every 10 minutes (${batchSize} posts/day across 19 hours).`}
            </p>
          </div>
        ) : jobName === 'process_queue' ? (
          <div className="p-4 bg-blue-50 rounded-xl border border-blue-200 text-sm text-blue-900">
            <div className="font-bold mb-1">
              Continuous Queue Drain (6:00 AM ET – 10:00 PM PT)
            </div>
            <p className="text-blue-800">
              Runs every 10 minutes during active hours whenever items are
              waiting in the generation queue.
            </p>
          </div>
        ) : (
          /* Time Slots */
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="block text-sm font-bold text-gray-700">
                Schedule Times (enter in UTC) - {scheduleTimes.length} slot
                {scheduleTimes.length !== 1 ? 's' : ''}
              </label>
              <div className="flex gap-2">
                {scheduleTimes.length > 1 && (
                  <button
                    onClick={() => setShowAllSlots(!showAllSlots)}
                    className="px-3 py-1 bg-gray-100 text-gray-700 rounded-lg font-bold hover:bg-gray-200 transition-all duration-300 text-sm"
                  >
                    {showAllSlots
                      ? '▼ Collapse'
                      : `▶ Show All (${scheduleTimes.length})`}
                  </button>
                )}
                <button
                  onClick={addTimeSlot}
                  className="px-3 py-1 bg-purple-100 text-purple-700 rounded-lg font-bold hover:bg-purple-200 transition-all duration-300 text-sm"
                >
                  + Add Time
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {scheduleTimes
                .slice(0, showAllSlots ? scheduleTimes.length : 1)
                .map((time, idx) => (
                  <div
                    key={idx}
                    className="p-4 bg-gray-50 rounded-xl border border-gray-200"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <span className="text-sm font-bold text-gray-700">
                        Slot {idx + 1}
                      </span>
                      {scheduleTimes.length > 1 && (
                        <button
                          onClick={() => removeTimeSlot(idx)}
                          className="text-red-500 hover:text-red-700 font-bold text-sm"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {/* Time Picker */}
                    <div className="flex gap-3 mb-3">
                      <div className="flex-1">
                        <input
                          type="number"
                          min="0"
                          max="23"
                          value={time.hour}
                          onChange={e =>
                            updateTimeSlot(idx, {
                              hour: Math.min(
                                23,
                                Math.max(0, parseInt(e.target.value) || 0)
                              ),
                            })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm"
                          placeholder="Hour"
                        />
                      </div>
                      <span className="flex items-center text-xl font-bold text-gray-400">
                        :
                      </span>
                      <div className="flex-1">
                        <input
                          type="number"
                          min="0"
                          max="59"
                          value={time.minute}
                          onChange={e =>
                            updateTimeSlot(idx, {
                              minute: Math.min(
                                59,
                                Math.max(0, parseInt(e.target.value) || 0)
                              ),
                            })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm"
                          placeholder="Minute"
                        />
                      </div>
                      <div className="flex flex-col items-end text-sm px-2">
                        <div className="text-gray-900 font-bold">
                          {String(time.hour).padStart(2, '0')}:
                          {String(time.minute).padStart(2, '0')} UTC
                        </div>
                        <div className="text-gray-500 text-xs">
                          {getLocalTimeString(time.hour, time.minute)} local
                        </div>
                      </div>
                    </div>

                    {/* Days of Week */}
                    <div className="flex gap-1">
                      {DAYS.map((day, dayIdx) => (
                        <button
                          key={dayIdx}
                          onClick={() => toggleDay(idx, dayIdx)}
                          className={`flex-1 py-1.5 rounded-lg font-bold transition-all duration-300 text-xs ${
                            time.days_of_week.includes(dayIdx)
                              ? 'bg-purple-500 text-white hover:bg-purple-600'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Jitter Configuration */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-bold text-gray-700">
              Randomize Timing (Jitter)
            </label>
            <input
              type="checkbox"
              checked={jitterEnabled}
              onChange={e => setJitterEnabled(e.target.checked)}
              className="w-5 h-5 text-purple-600 rounded focus:ring-2 focus:ring-purple-500"
            />
          </div>
          {jitterEnabled && (
            <div>
              <input
                type="range"
                min="0"
                max="60"
                value={jitterMinutes}
                onChange={e => setJitterMinutes(parseInt(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
              />
              <p className="text-sm text-gray-600 mt-1">
                ±{jitterMinutes} minutes{' '}
                {jitterMinutes > 0 ? '(random variation)' : '(exact times)'}
              </p>
            </div>
          )}
        </div>

        {/* Batch Size / Daily Target */}
        <div>
          <label className="block text-sm font-bold text-gray-700 mb-2">
            {jobName === 'autopost'
              ? 'Daily Post Target (posts/day)'
              : 'Batch Size (items per run)'}
          </label>
          <input
            type="number"
            min="1"
            max="500"
            value={batchSize}
            onChange={e =>
              setBatchSize(
                Math.min(500, Math.max(1, parseInt(e.target.value) || 1))
              )
            }
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          />
        </div>

        {/* Stats */}
        {schedule && (
          <div className="pt-4 border-t border-gray-200">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-gray-600">Total Runs:</span>
                <span className="ml-2 font-bold text-gray-900">
                  {schedule.total_runs}
                </span>
              </div>
              <div>
                <span className="text-gray-600">Last Run:</span>
                <span className="ml-2 font-bold text-gray-900">
                  {schedule.last_run_at
                    ? new Date(schedule.last_run_at).toLocaleString()
                    : 'Never'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Save Button */}
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-xl font-bold hover:from-purple-700 hover:to-blue-700 hover:scale-105 transition-all duration-300 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
        >
          {saving ? 'Saving...' : 'Save Schedule'}
        </button>
      </div>
    </div>
  );
}
