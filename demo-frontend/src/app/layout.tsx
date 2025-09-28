import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
//import '@coinbase/onchainkit/styles.css';
import "./globals.css";
import { Providers } from "@/components/layout/provider";
import { Header } from "@/components/layout/header";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "x402-flash | Lightning-Fast Micropayments for APIs",
  description:
    "Experience the future of API monetization with x402-flash. No settlement delays, sub-cent costs, and instant payment verification using Polygon Amoy testnet.",
  keywords:
    "micropayments, API monetization, blockchain payments, x402, Polygon, web3",
  authors: [{ name: "x402-flash team" }],
  viewport: "width=device-width, initial-scale=1",
  themeColor: "#3B82F6",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Providers>
          <Header />
          {children}
        </Providers>
      </body>
    </html>
  );
}
