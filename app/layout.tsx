import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Indeed Scraper Dashboard",
  description: "LinkedIn-style Indeed scraper powered by Apify"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}