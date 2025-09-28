"use client";
import { useState } from "react";
import Link from "next/link";
import { useAccount } from "wagmi";
import { WalletConnect } from "@/components/wallet-connect";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Copy, Check, Github, Zap, ExternalLink, Network } from "lucide-react";

export function Header() {
  const [copied, setCopied] = useState(false);
  const { address, isConnected } = useAccount();

  const copyAddress = async () => {
    if (address) {
      try {
        await navigator.clipboard.writeText(address);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        console.error("Failed to copy address:", err);
      }
    }
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-white/80 backdrop-blur-xl border-b border-gray-200/50 shadow-sm">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Left side - Logo and GitHub */}
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-3">
              {/* Logo */}
              <div className="relative">
                <div className="h-12 w-12 bg-gradient-to-br from-blue-500 via-purple-600 to-pink-500 rounded-xl flex items-center justify-center shadow-lg">
                  <Zap className="h-6 w-6 text-white" />
                </div>
                <div className="absolute -top-1 -right-1 h-4 w-4 bg-green-500 rounded-full border-2 border-white shadow-sm animate-pulse"></div>
              </div>

              {/* Brand */}
              <div className="flex items-center gap-3">
                <div>
                  <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
                    x402-flash
                  </h1>
                  <p className="text-xs text-gray-500 font-medium">
                    Lightning Micropayments
                  </p>
                </div>
                <Badge
                  variant="secondary"
                  className="hidden sm:flex items-center gap-1 bg-emerald-50 text-emerald-700 border-emerald-200"
                >
                  <div className="h-1.5 w-1.5 bg-emerald-500 rounded-full animate-pulse"></div>
                  Live Demo
                </Badge>
              </div>
            </div>

            {/* GitHub Link */}
            <Button
              variant="ghost"
              size="sm"
              asChild
              className="hidden md:flex hover:bg-gray-50 group"
            >
              <Link
                href="https://github.com/sleepysort/x402-flash"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2"
              >
                <Github className="h-4 w-4 group-hover:scale-110 transition-transform" />
                <span className="text-sm font-medium">View on GitHub</span>
                <ExternalLink className="h-3 w-3 opacity-50" />
              </Link>
            </Button>
          </div>

          {/* Right side - Network info, Wallet status, Connect button */}
          <div className="flex items-center gap-4">
            {/* Network Badge */}
            <div className="hidden sm:flex items-center gap-2 bg-blue-50 text-blue-700 px-3 py-2 rounded-lg border border-blue-200">
              <Network className="h-4 w-4" />
              <span className="text-sm font-medium">Polygon Amoy</span>
            </div>

            {/* Wallet Status */}
            {isConnected && address ? (
              <div className="flex items-center gap-2 bg-gradient-to-r from-green-50 to-emerald-50 text-green-700 px-4 py-2 rounded-xl border border-green-200/50 shadow-sm">
                <div className="h-2 w-2 bg-green-500 rounded-full animate-pulse"></div>
                <span className="text-sm font-mono font-medium">
                  {address.slice(0, 6)}...{address.slice(-4)}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={copyAddress}
                  className="h-7 w-7 p-0 hover:bg-green-100/70 rounded-lg transition-all"
                  title={copied ? "Copied!" : "Copy address"}
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-green-600" />
                  ) : (
                    <Copy className="h-3 w-3 hover:scale-110 transition-transform" />
                  )}
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-gradient-to-r from-amber-50 to-yellow-50 text-amber-700 px-4 py-2 rounded-xl border border-amber-200/50">
                <div className="h-2 w-2 bg-amber-500 rounded-full animate-pulse"></div>
                <span className="text-sm font-medium">Not Connected</span>
              </div>
            )}

            {/* Wallet Connect */}
            <WalletConnect />
          </div>
        </div>
      </div>
    </header>
  );
}
