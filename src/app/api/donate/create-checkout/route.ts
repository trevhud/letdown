import { container } from '@/lib/di-container';
import { StripeDonationService } from '@/services/donations/StripeDonationService';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { amount, postId } = await request.json();

    if (!amount || typeof amount !== 'number') {
      return NextResponse.json(
        { error: 'Amount is required and must be a number (in cents)' },
        { status: 400 }
      );
    }

    // Get donation service from DI container
    const donationService =
      container.resolve<StripeDonationService>('DonationService');

    // Create Stripe Checkout Session
    const session = await donationService.createCheckoutSession(amount, postId);

    return NextResponse.json({
      success: true,
      sessionId: session.id,
      url: session.url,
    });
  } catch (error) {
    const err = error as Error;
    console.error('Checkout session creation error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
