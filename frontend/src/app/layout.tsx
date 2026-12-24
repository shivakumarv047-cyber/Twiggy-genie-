import type { Metadata } from 'next';
import { AuthProvider } from '@/components/AuthContext';
import { FloatingGenieLauncher } from '@/components/FloatingGenieLauncher';
import { Navbar } from '@/components/Navbar';
import { ThemeProvider } from '@/components/ThemeProvider';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: 'Twiggy Genie — AI & MCP Food Ordering',
  description:
    'Order safely across 6 Indian cities through Twiggy Genie AI chat or any MCP-compatible assistant.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased selection:bg-[#F26419]/25">
        <ThemeProvider>
          <AuthProvider>
            <Navbar />
            <main className="mx-auto max-w-7xl px-3 sm:px-6 pt-6 pb-20">{children}</main>
            <FloatingGenieLauncher />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
