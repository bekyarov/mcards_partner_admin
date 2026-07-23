import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "mCards Network Builder",
  description: "Build, operate, and grow branded card networks with mCards.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        className={`${GeistSans.variable} ${GeistMono.variable} font-sans antialiased`}
      >
        <Providers>
          <div className="app-theme min-h-screen bg-[var(--app-bg)] text-[var(--app-text)]">{children}</div>
        </Providers>
      </body>
    </html>
  );
}
