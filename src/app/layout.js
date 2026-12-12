import './globals.css';

export const metadata = {
  title: 'PULP // STUDIO — Weekly Anthology & Films',
  description: 'Serialized webnovels, weekly print-at-home issues, and independent films.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-amber-500 selection:text-black">
        {children}
      </body>
    </html>
  );
}
