'use client';

import { useState } from 'react';

interface ShareButtonProps {
  url: string;
  headline: string;
}

export function ShareButton({ url, headline }: ShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const shareText = `${headline}`;

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: headline,
          text: shareText,
          url,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    await handleCopy();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // Fallback for older browsers
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  const fbShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(url)}`;
  const bskyShareUrl = `https://bsky.app/intent/compose?text=${encodeURIComponent(`${shareText}\n\n${url}`)}`;

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex flex-wrap justify-center gap-4">
        <button
          type="button"
          onClick={handleNativeShare}
          className="bg-white text-purple-700 px-10 py-4 rounded-full text-xl font-black hover:bg-purple-50 hover:scale-105 transition-all duration-300 shadow-2xl cursor-pointer"
        >
          {copied ? 'Link Copied!' : 'Share This'}
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="bg-white/15 backdrop-blur-md text-white border-2 border-white/40 px-8 py-4 rounded-full text-lg font-bold hover:bg-white/25 hover:scale-105 transition-all duration-300 cursor-pointer"
        >
          {copied ? 'Copied to Clipboard ✓' : 'Copy Link'}
        </button>
      </div>

      <div className="flex flex-wrap justify-center gap-3 text-sm font-bold">
        <a
          href={fbShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white transition-all"
        >
          Share on Facebook
        </a>
        <a
          href={xShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white transition-all"
        >
          Share on X
        </a>
        <a
          href={bskyShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white transition-all"
        >
          Share on Bluesky
        </a>
      </div>

      <p className="text-sm text-white/80 max-w-md">
        Tip: The link preview still shows the clickbait headline—send it to a
        friend and see if they fall for it too.
      </p>
    </div>
  );
}
