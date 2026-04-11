'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface ReviewBannerProps {
  contentId: string;
  status: 'pending' | 'approved' | 'rejected';
}

export function ReviewBanner({ contentId, status }: ReviewBannerProps) {
  const router = useRouter();
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const isPending = status === 'pending';
  const isApproved = status === 'approved';
  const isRejected = status === 'rejected';

  const handleApprove = async () => {
    setApproving(true);
    try {
      const response = await fetch('/api/content/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentId }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to approve content');
      }

      router.refresh();
    } catch (error) {
      console.error('Approval error:', error);
      alert(
        error instanceof Error ? error.message : 'Failed to approve content'
      );
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async () => {
    setRejecting(true);
    try {
      const response = await fetch('/api/content/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentId }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to reject content');
      }

      router.refresh();
    } catch (error) {
      console.error('Rejection error:', error);
      alert(
        error instanceof Error ? error.message : 'Failed to reject content'
      );
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div
      className={`sticky top-0 z-50 border-b-4 ${
        isPending
          ? 'bg-yellow-500 border-yellow-600'
          : isApproved
            ? 'bg-blue-500 border-blue-600'
            : 'bg-red-500 border-red-600'
      }`}
    >
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl">
              {isPending ? '⚠️' : isApproved ? '✓' : '✗'}
            </span>
            <div className="text-white">
              <p className="font-bold text-lg">
                {isPending
                  ? 'Pending Review'
                  : isApproved
                    ? 'Approved - Queued for Posting'
                    : 'Rejected'}
              </p>
              <p className="text-sm opacity-90">
                {isPending
                  ? 'Review this content before it goes live'
                  : isApproved
                    ? 'This content will be posted automatically'
                    : 'This content has been rejected'}
              </p>
            </div>
          </div>
          {isPending && (
            <div className="flex gap-3">
              <button
                onClick={handleApprove}
                disabled={approving}
                className="bg-white text-green-600 px-6 py-3 rounded-lg font-bold hover:bg-green-50 transition-colors shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {approving ? 'Approving...' : '✓ Approve'}
              </button>
              <button
                onClick={handleReject}
                disabled={rejecting}
                className="bg-white text-red-600 px-6 py-3 rounded-lg font-bold hover:bg-red-50 transition-colors shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {rejecting ? 'Rejecting...' : '✗ Reject'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
