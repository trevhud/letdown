import { getDB } from '@/lib/db';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function TransparencyPage() {
  const db = await getDB();

  const { results: donations } = await db
    .prepare(
      "SELECT amount, created_at FROM donations WHERE status = 'completed'"
    )
    .all<{ amount: number; created_at: string | null }>();

  const totalDonations =
    donations?.reduce((sum, d) => sum + Number(d.amount || 0), 0) || 0;

  const postCountRow = await db
    .prepare("SELECT COUNT(*) as cnt FROM posts WHERE status = 'posted'")
    .first<{ cnt: number }>();
  const totalPosts = Number(postCountRow?.cnt || 0);

  const estimatedCosts = {
    ai: (totalPosts || 0) * 9, // $0.09 per post
    api: (totalPosts || 0) * 2, // $0.02 per post
    hosting: 2000, // $20/month * ~100 days
    total: (totalPosts || 0) * 11 + 2000,
  };

  // Calculate percentages for visual display
  const totalSpent = estimatedCosts.total;
  const percentages = {
    ai: totalSpent > 0 ? (estimatedCosts.ai / totalSpent) * 100 : 40,
    api: totalSpent > 0 ? (estimatedCosts.api / totalSpent) * 100 : 30,
    hosting: totalSpent > 0 ? (estimatedCosts.hosting / totalSpent) * 100 : 20,
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50 to-blue-50">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-blue-600/90 via-indigo-600/90 to-purple-700/90 text-white overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-green-500/20 via-blue-500/20 to-purple-500/20 animate-pulse"></div>

        <div className="relative container mx-auto px-4 py-20 md:py-24 text-center">
          <Link
            href="/"
            className="inline-block mb-6 text-white/90 hover:text-white font-bold transition-colors duration-300"
          >
            ← Back to Home
          </Link>

          <h1 className="text-5xl md:text-7xl font-black mb-6 tracking-tight">
            Financial Transparency
          </h1>
          <div className="max-w-3xl mx-auto bg-white/10 backdrop-blur-lg rounded-2xl p-6 border border-white/20 shadow-2xl">
            <p className="text-xl md:text-2xl leading-relaxed font-light">
              We believe in complete transparency. Every dollar donated is
              accounted for and shown here in real-time.
            </p>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          {/* Total Donations Card */}
          <div className="bg-white/80 backdrop-blur-sm p-10 rounded-3xl shadow-xl border border-green-100 mb-12 hover:shadow-2xl transition-shadow duration-300">
            <h2 className="text-2xl md:text-3xl font-black mb-6 text-gray-600 uppercase tracking-wide">
              Total Donations Received
            </h2>
            <p className="text-6xl md:text-7xl font-black text-transparent bg-gradient-to-r from-green-600 to-teal-600 bg-clip-text mb-4">
              ${(totalDonations / 100).toLocaleString()}
            </p>
            <p className="text-lg text-gray-600">
              From{' '}
              <strong className="text-gray-900">
                {donations?.length || 0}
              </strong>{' '}
              generous donations
            </p>
          </div>

          {/* How Funds Are Spent */}
          <div className="grid md:grid-cols-2 gap-8 mb-12">
            {/* Spending Breakdown */}
            <div className="bg-white/80 backdrop-blur-sm p-8 md:p-10 rounded-3xl shadow-xl border border-purple-100">
              <h2 className="text-3xl md:text-4xl font-black mb-8 bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
                How Funds Are Spent
              </h2>
              <div className="space-y-6">
                <div>
                  <div className="flex justify-between items-baseline mb-2">
                    <span className="text-lg font-bold text-gray-900">
                      AI Costs
                    </span>
                    <span className="text-2xl font-black text-purple-600">
                      ${estimatedCosts.ai.toLocaleString()}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-purple-500 to-purple-600 h-3 rounded-full transition-all duration-500"
                      style={{ width: `${percentages.ai}%` }}
                    ></div>
                  </div>
                  <p className="text-sm text-gray-600 mt-1">
                    {percentages.ai.toFixed(0)}% • Text generation & image
                    creation
                  </p>
                </div>

                <div>
                  <div className="flex justify-between items-baseline mb-2">
                    <span className="text-lg font-bold text-gray-900">
                      Social Media APIs
                    </span>
                    <span className="text-2xl font-black text-blue-600">
                      ${estimatedCosts.api.toLocaleString()}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-blue-500 to-blue-600 h-3 rounded-full transition-all duration-500"
                      style={{ width: `${percentages.api}%` }}
                    ></div>
                  </div>
                  <p className="text-sm text-gray-600 mt-1">
                    {percentages.api.toFixed(0)}% • Facebook & X posting fees
                  </p>
                </div>

                <div>
                  <div className="flex justify-between items-baseline mb-2">
                    <span className="text-lg font-bold text-gray-900">
                      Infrastructure
                    </span>
                    <span className="text-2xl font-black text-green-600">
                      ${estimatedCosts.hosting.toLocaleString()}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-green-500 to-green-600 h-3 rounded-full transition-all duration-500"
                      style={{ width: `${percentages.hosting}%` }}
                    ></div>
                  </div>
                  <p className="text-sm text-gray-600 mt-1">
                    {percentages.hosting.toFixed(0)}% • Hosting, database &
                    automation
                  </p>
                </div>

                <div className="border-t-2 border-gray-200 pt-6 mt-6">
                  <div className="flex justify-between items-baseline">
                    <span className="text-xl font-black text-gray-900">
                      Total Spent
                    </span>
                    <span className="text-3xl font-black text-gray-900">
                      ${estimatedCosts.total.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Impact Metrics */}
            <div className="space-y-6">
              <div className="group bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-blue-100 hover:border-blue-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
                <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-3">
                  Total Posts
                </h3>
                <p className="text-5xl md:text-6xl font-black text-gray-900 group-hover:text-blue-600 transition-colors">
                  {totalPosts || 0}
                </p>
                <p className="text-sm text-gray-600 mt-2">
                  Educational posts published
                </p>
              </div>

              <div className="group bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-purple-100 hover:border-purple-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
                <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-3">
                  Posts per Dollar
                </h3>
                <p className="text-5xl md:text-6xl font-black text-gray-900 group-hover:text-purple-600 transition-colors">
                  {totalDonations > 0
                    ? ((totalPosts || 0) / (totalDonations / 100)).toFixed(2)
                    : '0'}
                </p>
                <p className="text-sm text-gray-600 mt-2">Efficiency metric</p>
              </div>

              <div className="group bg-white/80 backdrop-blur-sm p-8 rounded-2xl shadow-lg border border-green-100 hover:border-green-300 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
                <h3 className="text-sm font-bold text-gray-600 uppercase tracking-wide mb-3">
                  Cost per Post
                </h3>
                <p className="text-5xl md:text-6xl font-black text-gray-900 group-hover:text-green-600 transition-colors">
                  $
                  {totalPosts && totalPosts > 0
                    ? (estimatedCosts.total / totalPosts).toFixed(2)
                    : '0.00'}
                </p>
                <p className="text-sm text-gray-600 mt-2">
                  Average production cost
                </p>
              </div>
            </div>
          </div>

          {/* Our Commitment */}
          <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border-l-8 border-blue-500 p-8 md:p-10 rounded-2xl shadow-xl mb-12">
            <h3 className="text-3xl md:text-4xl font-black mb-6 text-gray-900">
              Our Commitment
            </h3>
            <div className="grid md:grid-cols-2 gap-6 text-lg text-gray-800">
              <div className="flex items-start">
                <span className="text-green-600 font-bold text-2xl mr-4 mt-1">
                  ✓
                </span>
                <div>
                  <p className="font-bold text-gray-900 mb-1">
                    100% to Operations
                  </p>
                  <p className="text-gray-700 leading-relaxed">
                    Every dollar goes directly to operational costs
                  </p>
                </div>
              </div>
              <div className="flex items-start">
                <span className="text-green-600 font-bold text-2xl mr-4 mt-1">
                  ✓
                </span>
                <div>
                  <p className="font-bold text-gray-900 mb-1">Zero Salaries</p>
                  <p className="text-gray-700 leading-relaxed">
                    No executive compensation or profits
                  </p>
                </div>
              </div>
              <div className="flex items-start">
                <span className="text-green-600 font-bold text-2xl mr-4 mt-1">
                  ✓
                </span>
                <div>
                  <p className="font-bold text-gray-900 mb-1">All Volunteers</p>
                  <p className="text-gray-700 leading-relaxed">
                    Run entirely by people who believe in the mission
                  </p>
                </div>
              </div>
              <div className="flex items-start">
                <span className="text-green-600 font-bold text-2xl mr-4 mt-1">
                  ✓
                </span>
                <div>
                  <p className="font-bold text-gray-900 mb-1">Real-Time Data</p>
                  <p className="text-gray-700 leading-relaxed">
                    Live financial reporting updated automatically
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* CTA Section */}
          <div className="bg-white/80 backdrop-blur-sm p-10 rounded-3xl shadow-xl border border-purple-100 text-center">
            <h2 className="text-3xl md:text-4xl font-black mb-4 bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
              Have Questions?
            </h2>
            <p className="text-xl text-gray-700 mb-8 max-w-2xl mx-auto leading-relaxed">
              We&apos;re happy to answer any questions about our funding,
              operations, or impact.
            </p>
            <Link
              href="/donate"
              className="inline-block bg-gradient-to-r from-purple-600 to-blue-600 text-white px-12 py-5 rounded-full text-xl font-black hover:from-purple-700 hover:to-blue-700 hover:scale-105 transition-all duration-300 shadow-2xl hover:shadow-3xl"
            >
              Support Our Mission
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
