import Link from 'next/link';

export default function DonateSuccessPage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 p-8">
      <div className="container mx-auto max-w-2xl">
        <div className="bg-white p-12 rounded-lg shadow-xl text-center">
          <div className="mb-6">
            <svg
              className="mx-auto h-24 w-24 text-green-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>

          <h1 className="text-4xl font-bold mb-4 text-gray-900">
            Thank You for Your Support!
          </h1>

          <p className="text-xl text-gray-700 mb-8">
            Your donation helps us fight misinformation and teach people to
            recognize manipulation tactics.
          </p>

          <div className="bg-blue-50 p-6 rounded-lg mb-8">
            <p className="text-gray-700 mb-4">
              <strong>What happens next?</strong>
            </p>
            <ul className="text-left space-y-2 text-gray-700">
              <li>✓ You&apos;ll receive a confirmation email from Stripe</li>
              <li>✓ Your donation is being processed securely</li>
              <li>✓ We&apos;ll use it to create more educational content</li>
            </ul>
          </div>

          <div className="space-y-4">
            <Link
              href="/"
              className="inline-block bg-gradient-to-r from-purple-600 to-blue-600 text-white px-8 py-3 rounded-lg font-bold hover:from-purple-700 hover:to-blue-700 transition-colors"
            >
              Back to Home
            </Link>

            <div className="mt-4">
              <Link
                href="/transparency"
                className="text-purple-600 font-semibold hover:underline"
              >
                View our financial transparency report
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-8 text-center text-gray-600">
          <p className="mb-2">Want to help in other ways?</p>
          <div className="flex justify-center gap-4 flex-wrap">
            <Link href="/" className="text-blue-600 hover:underline">
              Share our content
            </Link>
            <span>•</span>
            <Link href="/" className="text-blue-600 hover:underline">
              Follow us on social media
            </Link>
            <span>•</span>
            <Link href="/" className="text-blue-600 hover:underline">
              Tell a friend
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
