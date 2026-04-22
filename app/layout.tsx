import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClaimSight — AI Auto Damage Assessment",
  description:
    "AI-powered first-notice-of-loss triage for auto insurance claims. Upload a photo, get an instant damage assessment and repair cost estimate.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
