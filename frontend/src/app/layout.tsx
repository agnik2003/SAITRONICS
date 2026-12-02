import type { Metadata } from 'next';
import './globals.css';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Toaster } from 'react-hot-toast';
import SyncProvider from '@/components/providers/SyncProvider';

export const metadata: Metadata = {
  metadataBase: new URL('https://saitronics.com'),
  title: {
    default: 'SAITRONICS — Technology. Style. Experience. | Premium Electronics',
    template: '%s | Saitronics Premium Electronics',
  },
  description: 'Experience authentic flagship smartphones, OLED computing, and audiophile acoustics at Saitronics Uttarpara showroom. Official manufacturer warranties.',
  keywords: ['Saitronics', 'electronics showroom', 'flagship smartphones', 'Uttarpara', 'iPhone', 'Huawei RS', 'Samsung Galaxy', 'MacBook', 'audio'],
  authors: [{ name: 'Saitronics' }, { name: 'SM Software Resource Capital (SMSRC)' }],
  creator: 'Saitronics',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://saitronics.com',
    siteName: 'Saitronics',
    title: 'SAITRONICS — Technology. Style. Experience.',
    description: 'Clean Red & White Premium Electronics E-Commerce Experience. Showroom at Uttarpara, West Bengal.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className="min-h-screen flex flex-col bg-[#FFFFFF] text-[#252525] selection:bg-[#B5122A] selection:text-white overflow-x-clip">
        <SyncProvider>
          <Header />
          <main className="flex-1 min-w-0 w-full">
            {children}
          </main>
          <Footer />
        </SyncProvider>
        <Toaster
          position="bottom-right"
          toastOptions={{
            duration: 3500,
            style: {
              background: '#FFFFFF',
              color: '#252525',
              border: '1px solid #E9E9E9',
              borderLeft: '4px solid #B5122A',
              borderRadius: '8px',
              padding: '12px 18px',
              fontSize: '13px',
              fontWeight: '600',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.08)',
            },
            success: {
              iconTheme: { primary: '#198754', secondary: '#FFFFFF' },
            },
            error: {
              iconTheme: { primary: '#B5122A', secondary: '#FFFFFF' },
            },
          }}
        />
      </body>
    </html>
  );
}
