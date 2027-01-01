import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const sans = localFont({
  src: "./fonts/Inter.woff2",
  weight: "100 900",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Rishabh Madhwal · Software engineer",
  description: "Rishabh Madhwal, software engineer working on backend systems, AI agent tooling and developer tools.",
  openGraph: {
    title: "Rishabh Madhwal · Software engineer",
    description: "Software engineer. Backend systems, AI agent tooling and developer tools.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable}>
      <body>{children}</body>
    </html>
  );
}
