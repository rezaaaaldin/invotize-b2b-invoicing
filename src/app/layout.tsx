import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Invotize — Calm Invoicing, DP Milestones & Client Payment Intelligence",
  description:
    "Fullstack B2B invoicing, estimates Kanban pipeline, Down Payment (DP) milestone tracking, and dynamic Client Payment Speed Score in Indonesian Rupiah.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700&display=swap"
        />
      </head>
      <body className="min-h-screen antialiased selection:bg-[#111214] selection:text-white">
        {children}
      </body>
    </html>
  );
}
