import { injectable } from 'tsyringe';
import Stripe from 'stripe';
import { IDonationService } from '../interfaces/IDonationService';
import { supabaseAdmin } from '@/lib/supabase';

@injectable()
export class StripeDonationService implements IDonationService {
  private stripe: Stripe;
  private webhookSecret: string;

  constructor() {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      throw new Error('STRIPE_SECRET_KEY is not configured');
    }

    this.stripe = new Stripe(secretKey, {
      apiVersion: '2024-12-18.acacia' as Stripe.LatestApiVersion,
    });

    this.webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
  }

  async createCheckoutSession(
    amount: number,
    postId?: string,
    successUrl?: string,
    cancelUrl?: string
  ): Promise<Stripe.Checkout.Session> {
    // Validate amount (minimum $1, maximum $10,000)
    if (amount < 100 || amount > 1000000) {
      throw new Error(
        'Invalid donation amount. Must be between $1 and $10,000.'
      );
    }

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';

    const session = await this.stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'Donation to Letdown',
              description: 'Support media literacy education',
            },
            unit_amount: amount,
          },
          quantity: 1,
        },
      ],
      success_url:
        successUrl ||
        `${baseUrl}/donate/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl || `${baseUrl}/donate`,
      metadata: {
        postId: postId || '',
      },
      // Optional: collect customer email
      customer_email: undefined, // Let Stripe collect it during checkout
    });

    // Create pending donation record
    await supabaseAdmin.from('donations').insert({
      stripe_session_id: session.id,
      amount,
      currency: 'usd',
      status: 'pending',
      post_id: postId || null,
    });

    return session;
  }

  constructWebhookEvent(
    payload: string | Buffer,
    signature: string
  ): Stripe.Event {
    if (!this.webhookSecret) {
      throw new Error('STRIPE_WEBHOOK_SECRET is not configured');
    }

    try {
      const event = this.stripe.webhooks.constructEvent(
        payload,
        signature,
        this.webhookSecret
      );
      return event;
    } catch (error) {
      const err = error as Error;
      console.error('Webhook signature verification failed:', err.message);
      throw new Error(`Webhook signature verification failed: ${err.message}`);
    }
  }

  async handleCheckoutComplete(
    session: Stripe.Checkout.Session
  ): Promise<void> {
    console.log('Processing successful checkout:', session.id);

    const { data: existingDonation } = await supabaseAdmin
      .from('donations')
      .select('*')
      .eq('stripe_session_id', session.id)
      .single();

    if (!existingDonation) {
      console.warn('No pending donation found for session:', session.id);
      // Create it anyway (in case webhook arrived before our API created it)
      await supabaseAdmin.from('donations').insert({
        stripe_session_id: session.id,
        amount: session.amount_total || 0,
        currency: session.currency || 'usd',
        status: 'completed',
        donor_email: session.customer_details?.email || null,
        post_id: session.metadata?.postId || null,
      });
      return;
    }

    // Update existing donation to completed
    const { error } = await supabaseAdmin
      .from('donations')
      .update({
        status: 'completed',
        donor_email: session.customer_details?.email || null,
      })
      .eq('stripe_session_id', session.id);

    if (error) {
      console.error('Failed to update donation:', error);
      throw new Error(`Failed to update donation: ${error.message}`);
    }

    console.log('✓ Donation marked as completed:', session.id);
  }
}
