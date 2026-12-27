import { injectable } from 'tsyringe';
import Stripe from 'stripe';
import { IDonationService } from '../interfaces/IDonationService';
import { getDB, newId, nowIso } from '@/lib/db';

@injectable()
export class StripeDonationService implements IDonationService {
  private getStripe(): Stripe {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      throw new Error('STRIPE_SECRET_KEY is not configured');
    }
    return new Stripe(secretKey, {
      apiVersion: '2024-12-18.acacia' as Stripe.LatestApiVersion,
    });
  }

  async createCheckoutSession(
    amount: number,
    postId?: string,
    successUrl?: string,
    cancelUrl?: string
  ): Promise<Stripe.Checkout.Session> {
    if (amount < 100 || amount > 1000000) {
      throw new Error(
        'Invalid donation amount. Must be between $1 and $10,000.'
      );
    }

    const stripe = this.getStripe();
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3005';

    const session = await stripe.checkout.sessions.create({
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
      customer_email: undefined,
    });

    const db = await getDB();
    await db
      .prepare(
        `INSERT INTO donations (id, stripe_session_id, amount, currency, status, post_id, created_at)
         VALUES (?, ?, ?, 'usd', 'pending', ?, ?)`
      )
      .bind(newId(), session.id, amount, postId || null, nowIso())
      .run();

    return session;
  }

  constructWebhookEvent(
    payload: string | Buffer,
    signature: string
  ): Stripe.Event {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
    if (!webhookSecret) {
      throw new Error('STRIPE_WEBHOOK_SECRET is not configured');
    }

    try {
      return this.getStripe().webhooks.constructEvent(
        payload,
        signature,
        webhookSecret
      );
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
    const db = await getDB();

    const existingDonation = await db
      .prepare('SELECT id FROM donations WHERE stripe_session_id = ?')
      .bind(session.id)
      .first<{ id: string }>();

    if (!existingDonation) {
      await db
        .prepare(
          `INSERT INTO donations (id, stripe_session_id, amount, currency, status, donor_email, post_id, created_at)
           VALUES (?, ?, ?, ?, 'completed', ?, ?, ?)`
        )
        .bind(
          newId(),
          session.id,
          session.amount_total || 0,
          session.currency || 'usd',
          session.customer_details?.email || null,
          session.metadata?.postId || null,
          nowIso()
        )
        .run();
      return;
    }

    await db
      .prepare(
        "UPDATE donations SET status = 'completed', donor_email = ? WHERE stripe_session_id = ?"
      )
      .bind(session.customer_details?.email || null, session.id)
      .run();

    console.log('✓ Donation marked as completed:', session.id);
  }
}
