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

const BOT_UA_REGEX =
  /bot|crawl|spider|slurp|facebookexternalhit|meta-externalagent|headlesschrome|lighthouse|preview/i;

export function ClickTracker({ slug, utmParams }: ClickTrackerProps) {
  const [clickId, setClickId] = useState<string | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const maxScrollRef = useRef<number>(0);
  const updateIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastSentRef = useRef<{ time: number; scroll: number }>({
    time: 0,
    scroll: 0,
  });

  // Track initial click (skip obvious bots / headless browsers)
  useEffect(() => {
    const userAgent = navigator.userAgent || '';
    if (navigator.webdriver || BOT_UA_REGEX.test(userAgent)) {
      return;
    }

    const trackClick = async () => {
      try {
        const sessionId = getOrCreateSessionId();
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
          const data = (await response.json()) as { click_id?: string };
          if (data.click_id) setClickId(data.click_id);
        }
      } catch (error) {
        console.error('[ClickTracker] Error tracking click:', error);
      }
    };

    trackClick();
  }, [slug, utmParams]);

  // Track time on page and peak scroll depth
  useEffect(() => {
    if (!clickId) return;

    const getScrollDepth = (): number => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const scrollHeight = document.documentElement.scrollHeight;
      const clientHeight = document.documentElement.clientHeight;
      const scrollable = scrollHeight - clientHeight;

      if (scrollable <= 0) return scrollTop > 0 ? 100 : 0;
      return Math.min(100, Math.max(0, Math.floor((scrollTop / scrollable) * 100)));
    };

    const updateMetrics = async () => {
      const timeOnPage = Math.floor((Date.now() - startTimeRef.current) / 1000);
      const scrollDepth = Math.max(maxScrollRef.current, getScrollDepth());
      maxScrollRef.current = scrollDepth;

      if (
        timeOnPage === lastSentRef.current.time &&
        scrollDepth === lastSentRef.current.scroll
      ) {
        return;
      }
      lastSentRef.current = { time: timeOnPage, scroll: scrollDepth };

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

    updateIntervalRef.current = setInterval(updateMetrics, 10000);

    const handleScroll = () => {
      const current = getScrollDepth();
      if (current > maxScrollRef.current) {
        maxScrollRef.current = current;
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });

    const handleBeforeUnload = () => {
      if (clickId) {
        const timeOnPage = Math.floor(
          (Date.now() - startTimeRef.current) / 1000
        );
        const scrollDepth = Math.max(maxScrollRef.current, getScrollDepth());
        const data = JSON.stringify({
          click_id: clickId,
          time_on_page: timeOnPage,
          scroll_depth: scrollDepth,
        });
        navigator.sendBeacon('/api/clicks/update', data);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      if (updateIntervalRef.current) {
        clearInterval(updateIntervalRef.current);
      }
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      updateMetrics();
    };
  }, [clickId]);

  return null;
}
