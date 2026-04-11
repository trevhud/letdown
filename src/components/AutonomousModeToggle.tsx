'use client';

import { useState, useEffect } from 'react';

export function AutonomousModeToggle() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  // Fetch current state on mount
  useEffect(() => {
    fetchAutonomousMode();
  }, []);

  const fetchAutonomousMode = async () => {
    try {
      const response = await fetch('/api/settings/autonomous-mode');
      const data = await response.json();
      setEnabled(data.enabled);
    } catch (error) {
      console.error('Failed to fetch autonomous mode:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleAutonomousMode = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/settings/autonomous-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !enabled }),
      });

      const data = await response.json();
      if (data.success) {
        setEnabled(!enabled);
      } else {
        console.error('Failed to toggle autonomous mode:', data.error);
        alert('Failed to toggle autonomous mode');
      }
    } catch (error) {
      console.error('Error toggling autonomous mode:', error);
      alert('Error toggling autonomous mode');
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={toggleAutonomousMode}
      disabled={loading}
      className={`px-6 py-3 border rounded-xl font-bold transition-all duration-300 shadow-md hover:scale-105 ${
        enabled
          ? 'bg-green-500 text-white border-green-600 hover:bg-green-600'
          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
      } ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      {loading ? (
        'Loading...'
      ) : (
        <>
          Autonomous Mode:{' '}
          <span className="font-black">{enabled ? 'ON' : 'OFF'}</span>
        </>
      )}
    </button>
  );
}
