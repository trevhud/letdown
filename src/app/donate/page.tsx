'use client';

import Link from 'next/link';
import { useState } from 'react';

export default function DonatePage() {
  const donationAmounts = [
    { amount: 5, impact: '1 educational post' },
    { amount: 25, impact: '5 posts reaching hundreds' },
    { amount: 50, impact: '10 posts + visual content' },
    { amount: 100, impact: '20+ posts across platforms' },
  ];
  const [customAmount, setCustomAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDonation = async (amount: number) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/donate/create-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amount * 100, // Convert dollars to cents
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create checkout session');
      }

      // Redirect to Stripe Checkout
      if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error('No checkout URL returned');
      }
    } catch (err) {
      const error = err as Error;
      console.error('Donation error:', error);
      setError(error.message);
      setLoading(false);
    }
  };

  const handleCustomDonation = () => {
    const amount = parseFloat(customAmount);
    if (isNaN(amount) || amount < 1 || amount > 10000) {
      setError('Please enter a valid amount between $1 and $10,000');
      return;
    }
    handleDonation(amount);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50 to-blue-50">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-purple-600/90 via-blue-600/90 to-indigo-700/90 text-white overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-red-500/20 via-purple-500/20 to-blue-500/20 animate-pulse"></div>

        <div className="relative container mx-auto px-4 py-20 md:py-24 text-center">
          <Link
            href="/"
            className="inline-block mb-6 text-white/90 hover:text-white font-bold transition-colors duration-300"
          >
            ← Back to Home
          </Link>

          <h1 className="text-5xl md:text-7xl font-black mb-6 tracking-tight">
            Support the Mission
          </h1>
          <div className="max-w-3xl mx-auto bg-white/10 backdrop-blur-lg rounded-2xl p-6 border border-white/20 shadow-2xl">
            <p className="text-xl md:text-2xl leading-relaxed font-light">
              Help us fight algorithmic manipulation by teaching people to
              recognize fake news and clickbait.
            </p>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-16 md:py-24">
        <div className="max-w-5xl mx-auto">
          {/* Donation Amounts */}
          <div className="bg-white/80 backdrop-blur-sm p-8 md:p-10 rounded-3xl shadow-xl border border-purple-100 mb-12">
            <h2 className="text-3xl md:text-4xl font-black mb-8 text-center bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
              Choose Your Contribution
            </h2>

            {error && (
              <div className="bg-red-50 border-l-4 border-red-400 p-4 mb-6 rounded-r-2xl">
                <p className="text-sm text-red-700">
                  <strong>Error:</strong> {error}
                </p>
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-6 mb-8">
              {donationAmounts.map(({ amount, impact }) => (
                <button
                  key={amount}
                  className="group bg-gradient-to-r from-purple-600 to-blue-600 text-white p-8 rounded-2xl font-bold hover:from-purple-700 hover:to-blue-700 hover:scale-105 hover:shadow-2xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                  disabled={loading}
                  onClick={() => handleDonation(amount)}
                >
                  <div className="text-4xl md:text-5xl font-black mb-2">
                    ${amount}
                  </div>
                  <div className="text-sm md:text-base text-white/90 font-normal">
                    {impact}
                  </div>
                </button>
              ))}
            </div>

            <div className="mb-6">
              <label className="block text-sm font-bold text-gray-700 uppercase tracking-wide mb-3">
                Custom Amount
              </label>
              <div className="flex gap-3">
                <div className="flex-1 relative">
                  <span className="absolute left-4 top-4 text-gray-500 text-lg">
                    $
                  </span>
                  <input
                    type="number"
                    placeholder="Enter amount"
                    value={customAmount}
                    onChange={e => setCustomAmount(e.target.value)}
                    className="w-full pl-10 pr-4 py-4 border-2 border-gray-300 rounded-2xl focus:ring-2 focus:ring-purple-600 focus:border-transparent transition-all duration-300 text-lg"
                    disabled={loading}
                    min="1"
                    max="10000"
                    step="1"
                  />
                </div>
                <button
                  className="bg-gradient-to-r from-purple-600 to-blue-600 text-white px-10 py-4 rounded-2xl font-bold hover:from-purple-700 hover:to-blue-700 hover:scale-105 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 shadow-lg hover:shadow-xl"
                  disabled={loading || !customAmount}
                  onClick={handleCustomDonation}
                >
                  {loading ? 'Processing...' : 'Donate'}
                </button>
              </div>
            </div>

            <div className="bg-blue-50/50 border-l-4 border-blue-400 p-6 rounded-r-2xl">
              <p className="text-sm text-gray-700 leading-relaxed">
                <strong>🔒 Secure payments powered by Stripe.</strong> Your
                payment information is encrypted and secure. We never see your
                card details.
              </p>
            </div>
          </div>

          {/* Where Money Goes */}
          <div className="bg-white/80 backdrop-blur-sm p-8 md:p-10 rounded-3xl shadow-xl border border-blue-100 mb-12">
            <h2 className="text-3xl md:text-4xl font-black mb-8 bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              Where Your Money Goes
            </h2>
            <div className="space-y-6">
              <div className="group flex items-start bg-purple-50/50 p-6 rounded-2xl border border-purple-100 hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                <span className="text-purple-600 font-bold mr-4 text-2xl mt-1">
                  →
                </span>
                <div className="flex-1">
                  <div className="flex justify-between items-baseline mb-2">
                    <strong className="text-xl text-gray-900">AI Costs</strong>
                    <span className="text-2xl font-black text-purple-600">
                      40%
                    </span>
                  </div>
                  <p className="text-gray-700 leading-relaxed">
                    Text generation and image creation to produce educational
                    content
                  </p>
                </div>
              </div>
              <div className="group flex items-start bg-blue-50/50 p-6 rounded-2xl border border-blue-100 hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                <span className="text-blue-600 font-bold mr-4 text-2xl mt-1">
                  →
                </span>
                <div className="flex-1">
                  <div className="flex justify-between items-baseline mb-2">
                    <strong className="text-xl text-gray-900">
                      Social Media APIs
                    </strong>
                    <span className="text-2xl font-black text-blue-600">
                      30%
                    </span>
                  </div>
                  <p className="text-gray-700 leading-relaxed">
                    Posting to X (Twitter) and Facebook to reach people where
                    they are
                  </p>
                </div>
              </div>
              <div className="group flex items-start bg-green-50/50 p-6 rounded-2xl border border-green-100 hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                <span className="text-green-600 font-bold mr-4 text-2xl mt-1">
                  →
                </span>
                <div className="flex-1">
                  <div className="flex justify-between items-baseline mb-2">
                    <strong className="text-xl text-gray-900">
                      Infrastructure
                    </strong>
                    <span className="text-2xl font-black text-green-600">
                      20%
                    </span>
                  </div>
                  <p className="text-gray-700 leading-relaxed">
                    Hosting, database, and automation costs to keep everything
                    running
                  </p>
                </div>
              </div>
              <div className="group flex items-start bg-orange-50/50 p-6 rounded-2xl border border-orange-100 hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                <span className="text-orange-600 font-bold mr-4 text-2xl mt-1">
                  →
                </span>
                <div className="flex-1">
                  <div className="flex justify-between items-baseline mb-2">
                    <strong className="text-xl text-gray-900">
                      Quality Assurance
                    </strong>
                    <span className="text-2xl font-black text-orange-600">
                      10%
                    </span>
                  </div>
                  <p className="text-gray-700 leading-relaxed">
                    Review and improvement of educational content quality
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Our Promise */}
          <div className="bg-gradient-to-br from-blue-50 to-purple-50 border-l-8 border-blue-500 p-8 md:p-10 rounded-2xl shadow-xl mb-12">
            <h3 className="text-2xl md:text-3xl font-black mb-6 text-gray-900">
              Our Promise
            </h3>
            <div className="space-y-4 text-lg text-gray-800">
              <div className="flex items-start">
                <span className="text-green-600 font-bold text-2xl mr-4">
                  ✓
                </span>
                <p className="leading-relaxed">
                  <strong>100% of donations</strong> go directly to operational
                  costs
                </p>
              </div>
              <div className="flex items-start">
                <span className="text-green-600 font-bold text-2xl mr-4">
                  ✓
                </span>
                <p className="leading-relaxed">
                  <strong>No salaries or profits</strong> — everyone is a
                  volunteer
                </p>
              </div>
              <div className="flex items-start">
                <span className="text-green-600 font-bold text-2xl mr-4">
                  ✓
                </span>
                <p className="leading-relaxed">
                  <strong>Complete transparency</strong> with real-time
                  financial reporting
                </p>
              </div>
              <div className="flex items-start">
                <span className="text-green-600 font-bold text-2xl mr-4">
                  ✓
                </span>
                <p className="leading-relaxed">
                  <strong>Non-partisan mission</strong> to improve media
                  literacy for everyone
                </p>
              </div>
            </div>
          </div>

          {/* Transparency Link */}
          <div className="text-center">
            <Link
              href="/transparency"
              className="inline-block bg-white text-purple-600 px-10 py-4 rounded-full text-lg font-black hover:bg-purple-50 hover:scale-105 transition-all duration-300 shadow-xl hover:shadow-2xl border-2 border-purple-200"
            >
              See our complete transparency report →
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
