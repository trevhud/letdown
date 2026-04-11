import Stripe from 'stripe';

export interface IDonationService {
  /**
   * Create a Stripe Checkout Session for a one-time donation
   * @param amount - Amount in cents (e.g., 500 = $5.00)
   * @param postId - Optional post ID for attribution
   * @param successUrl - URL to redirect to on success
   * @param cancelUrl - URL to redirect to on cancel
   * @returns Checkout session with URL for redirect
   */
  createCheckoutSession(
    amount: number,
    postId?: string,
    successUrl?: string,
    cancelUrl?: string
  ): Promise<Stripe.Checkout.Session>;

  /**
   * Verify and construct a Stripe webhook event
   * @param payload - Raw request body as string or buffer
   * @param signature - Stripe-Signature header value
   * @returns Verified Stripe event
   */
  constructWebhookEvent(
    payload: string | Buffer,
    signature: string
  ): Stripe.Event;

  /**
   * Handle successful checkout completion
   * @param session - Stripe checkout session from webhook
   */
  handleCheckoutComplete(session: Stripe.Checkout.Session): Promise<void>;
}
