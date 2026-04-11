import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { AutonomousModeToggle } from '@/components/AutonomousModeToggle';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Redirect to login if not authenticated
  if (!user) {
    redirect('/login');
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50 to-blue-50">
      {/* Global Header for all dashboard pages */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-sm border-b border-purple-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-8 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-black bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
              Letdown Dashboard
            </h1>
            <p className="text-gray-600 text-sm">
              Welcome back, <span className="font-bold">{user.email}</span>
            </p>
          </div>
          <div className="flex gap-4">
            <AutonomousModeToggle />
            <form action="/auth/logout" method="post">
              <button
                type="submit"
                className="px-6 py-3 bg-white text-gray-700 border border-gray-300 rounded-xl font-bold hover:bg-gray-50 hover:scale-105 transition-all duration-300 shadow-md"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Page content */}
      <main className="p-8">{children}</main>
    </div>
  );
}
