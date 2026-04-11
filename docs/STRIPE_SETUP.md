# Stripe Donation Setup Guide

This guide explains how to set up and test the Stripe donation integration for Letdown.

## Prerequisites

1. A Stripe account (sign up at https://stripe.com)
2. Node.js and npm installed
3. Local Supabase instance running or connection to hosted Supabase

## Setup Steps

### 1. Get Stripe API Keys

1. Log in to https://dashboard.stripe.com
2. Navigate to **Developers → API keys**
3. Copy your **Publishable key** (starts with `pk_test_`)
4. Copy your **Secret key** (starts with `sk_test_`)
5. Add them to your `.env.local`:

```bash
STRIPE_SECRET_KEY=sk_test_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

### 2. Set Up Webhook Endpoint

For local development, use the Stripe CLI to forward webhooks:

#### Install Stripe CLI

```bash
# macOS (Homebrew)
brew install stripe/stripe-cli/stripe

# Or download from: https://github.com/stripe/stripe-cli/releases
```

#### Login to Stripe CLI

```bash
stripe login
```

#### Forward Webhooks to Local Server

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

This will output a webhook signing secret (starts with `whsec_`). Copy it to your `.env.local`:

```bash
STRIPE_WEBHOOK_SECRET=whsec_...
```

**Keep this terminal running while testing!**

### 3. Test the Donation Flow

1. Start your Next.js development server:

```bash
npm run dev
```

2. Visit http://localhost:3000/donate

3. Click any donation amount or enter a custom amount

4. You'll be redirected to Stripe Checkout (test mode)

5. Use test card: `4242 4242 4242 4242`
   - Expiry: Any future date (e.g., `12/25`)
   - CVC: Any 3 digits (e.g., `123`)
   - ZIP: Any 5 digits (e.g., `12345`)

6. Complete the payment

7. You should be redirected to `/donate/success`

8. Check your terminal running `stripe listen` - you should see the webhook event logged

9. Verify the donation in your database:

```sql
SELECT * FROM donations ORDER BY created_at DESC LIMIT 5;
```

You should see a record with `status='completed'`.

## Testing Scenarios

### Test Successful Donation

- Card: `4242 4242 4242 4242`
- Expected: Payment succeeds, webhook fires, donation marked as `completed`

### Test Declined Card

- Card: `4000 0000 0000 0002`
- Expected: Payment fails at Stripe Checkout, user stays on checkout page

### Test Webhook Failures

Stop the `stripe listen` process to simulate webhook delivery issues. The donation will be created but stay in `pending` state until webhooks are restored.

## Production Deployment

### 1. Create Production Webhook Endpoint

1. Go to https://dashboard.stripe.com/webhooks
2. Click **+ Add endpoint**
3. URL: `https://yourdomain.com/api/webhooks/stripe`
4. Events to send: Select `checkout.session.completed` and `checkout.session.expired`
5. Copy the **Signing secret** (starts with `whsec_`)

### 2. Update Environment Variables

Update your production environment (Netlify, Vercel, etc.) with:

```bash
STRIPE_SECRET_KEY=sk_live_...  # Live secret key, not test
STRIPE_WEBHOOK_SECRET=whsec_...  # Production webhook secret
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...  # Live publishable key
```

### 3. Switch to Live Mode

In the Stripe Dashboard, toggle from **Test mode** to **Live mode** using the switch in the top right.

## Monitoring

### View Donations

Query Supabase:

```sql
SELECT
  id,
  amount,
  currency,
  status,
  donor_email,
  created_at
FROM donations
WHERE status = 'completed'
ORDER BY created_at DESC;
```

### View Stripe Events

- Test mode: https://dashboard.stripe.com/test/events
- Live mode: https://dashboard.stripe.com/events

### Debug Webhook Issues

1. Check webhook delivery logs in Stripe Dashboard
2. Look for signature verification errors in your app logs
3. Verify `STRIPE_WEBHOOK_SECRET` is correct
4. Ensure webhook endpoint is publicly accessible (for production)

## Architecture

### Flow Diagram

```
User clicks donate button
    ↓
POST /api/donate/create-checkout
    ↓
StripeDonationService.createCheckoutSession()
    ↓
Creates Stripe Checkout Session
    ↓
Creates donation record (status='pending')
    ↓
Returns session URL to client
    ↓
Client redirects to Stripe Checkout
    ↓
User completes payment
    ↓
Stripe sends webhook to /api/webhooks/stripe
    ↓
Webhook handler verifies signature
    ↓
StripeDonationService.handleCheckoutComplete()
    ↓
Updates donation to status='completed'
    ↓
User redirected to /donate/success
```

### Database Schema

```sql
CREATE TABLE donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID REFERENCES posts(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  stripe_session_id TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
  donor_email TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Troubleshooting

### "STRIPE_SECRET_KEY is not configured"

Make sure `.env.local` exists and contains your Stripe keys. Restart your dev server after adding them.

### "Webhook signature verification failed"

1. Check that `STRIPE_WEBHOOK_SECRET` matches the value from `stripe listen`
2. For production, ensure you're using the webhook secret from the Stripe Dashboard
3. Verify the webhook endpoint is receiving the raw request body (not JSON-parsed)

### Donation stuck in "pending"

1. Check if webhooks are being delivered (look at `stripe listen` terminal)
2. Check for errors in webhook handler logs
3. Manually trigger a test webhook:

```bash
stripe trigger checkout.session.completed
```

### Amount validation errors

- Minimum: $1.00 (100 cents)
- Maximum: $10,000.00 (1000000 cents)
- Must be an integer (cents, not dollars with decimals)

## Additional Resources

- [Stripe Testing Cards](https://stripe.com/docs/testing)
- [Stripe Checkout Documentation](https://stripe.com/docs/payments/checkout)
- [Stripe Webhooks Guide](https://stripe.com/docs/webhooks)
- [Stripe CLI Documentation](https://stripe.com/docs/stripe-cli)
