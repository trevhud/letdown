'use client';

import { useEffect, useRef, useState } from 'react';
import { getOrCreateSessionId } from '@/lib/session';

interface ClickTrackerProps {
  contentId: string;
  slug: string;
  utmParams: {
    utm_source?: string;
    utm_account?: string;
    utm_model?: string;
    utm_variant?: string;
  };
}

export function ClickTracker({ slug, utmParams }: ClickTrackerProps) {
  const [clickId, setClickId] = useState<string | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const updateIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastUpdateRef = useRef<number>(0);

  // Track initial click
  useEffect(() => {
    const trackClick = async () => {
      try {
        const sessionId = getOrCreateSessionId();
        const userAgent = navigator.userAgent;
        const referrer = document.referrer;

        const response = await fetch('/api/clicks/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug,
            session_id: sessionId,
            user_agent: userAgent,
            referrer,
            ...utmParams,
          }),
        });

        if (response.ok) {
          const data = await response.json();
          setClickId(data.click_id);
          console.log('[ClickTracker] Click tracked:', data);
        } else {
          console.error(
            '[ClickTracker] Failed to track click:',
            response.status
          );
        }
      } catch (error) {
        console.error('[ClickTracker] Error tracking click:', error);
      }
    };

    trackClick();
  }, [slug, utmParams]);

  // Track time on page and scroll depth
  useEffect(() => {
    if (!clickId) return;

    const getScrollDepth = (): number => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const scrollHeight = document.documentElement.scrollHeight;
      const clientHeight = document.documentElement.clientHeight;
      const scrollable = scrollHeight - clientHeight;

      if (scrollable === 0) return 100;
      return Math.min(100, Math.max(0, (scrollTop / scrollable) * 100));
    };

    const updateMetrics = async () => {
      const timeOnPage = Math.floor((Date.now() - startTimeRef.current) / 1000);
      const scrollDepth = Math.floor(getScrollDepth());

      // Only update if time has changed significantly (avoid spam)
      if (timeOnPage === lastUpdateRef.current) return;
      lastUpdateRef.current = timeOnPage;

      try {
        await fetch('/api/clicks/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            click_id: clickId,
            time_on_page: timeOnPage,
            scroll_depth: scrollDepth,
          }),
        });
      } catch (error) {
        console.error('[ClickTracker] Error updating metrics:', error);
      }
    };

    // Update metrics every 10 seconds
    updateIntervalRef.current = setInterval(updateMetrics, 10000);

    // Update on scroll (debounced by the interval)
    const handleScroll = () => {
      // Scroll updates will be picked up by the next interval
    };
    window.addEventListener('scroll', handleScroll, { passive: true });

    // Update immediately before page unload
    const handleBeforeUnload = () => {
      if (clickId) {
        const timeOnPage = Math.floor(
          (Date.now() - startTimeRef.current) / 1000
        );
        const scrollDepth = Math.floor(getScrollDepth());

        // Use sendBeacon for reliable delivery even as page unloads
        const data = JSON.stringify({
          click_id: clickId,
          time_on_page: timeOnPage,
          scroll_depth: scrollDepth,
        });

        navigator.sendBeacon('/api/clicks/update', data);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    // Cleanup
    return () => {
      if (updateIntervalRef.current) {
        clearInterval(updateIntervalRef.current);
      }
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('beforeunload', handleBeforeUnload);

      // Final update on unmount
      updateMetrics();
    };
  }, [clickId]);

  // This component doesn't render anything visible
  return null;
}
