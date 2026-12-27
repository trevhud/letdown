'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function SyncMetricsButton({
  lastSyncedAt,
}: {
  lastSyncedAt: string | null;
}) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSync() {
    setSyncing(true);
    setStatus(null);
    try {
      const res = await fetch('/api/facebook/posts/sync-metrics', {
        method: 'POST',
      });
      const data = (await res.json()) as {
        synced?: number;
        total?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Sync failed');
      setStatus(`Synced ${data.synced ?? 0}/${data.total ?? 0} posts`);
      router.refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={handleSync}
        disabled={syncing}
        className="px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl font-bold text-sm hover:from-indigo-700 hover:to-purple-700 transition-all shadow-md disabled:opacity-60 cursor-pointer"
      >
        {syncing ? 'Syncing FB Insights...' : 'Sync FB Insights'}
      </button>
      {status && (
        <span className="text-sm font-semibold text-indigo-700">{status}</span>
      )}
      {!status && lastSyncedAt && (
        <span className="text-xs text-gray-500">
          Last synced: {new Date(lastSyncedAt).toLocaleString()}
        </span>
      )}
    </div>
  );
}
