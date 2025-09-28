"use client";

import { useState } from "react";
import { useAccount } from "wagmi";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  Zap,
  Wallet,
  CreditCard,
  ArrowRight,
  CheckCircle,
  XCircle,
  Globe,
  AlertTriangle,
  Banknote,
} from "lucide-react";

interface ApiResponse {
  status: number;
  data: any;
  paymentInfo?: {
    amount: string;
    asset: string;
    network: string;
    payTo: string;
  };
}

export function X402Demo() {
  const { address, isConnected } = useAccount();
  const [apiResponse, setApiResponse] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [currentEndpoint, setCurrentEndpoint] = useState<string>("");
  const [paymentStep, setPaymentStep] = useState<
    | "idle"
    | "requesting"
    | "payment-required"
    | "processing"
    | "success"
    | "error"
  >("idle");

  const makeX402Request = async (endpoint: string) => {
    if (!isConnected) {
      setPaymentStep("error");
      setApiResponse({
        status: 0,
        data: { error: "Please connect your wallet first" },
      });
      return;
    }

    setLoading(true);
    setPaymentStep("requesting");
    setCurrentEndpoint(endpoint);
    setApiResponse(null);

    try {
      // Step 1: Make initial request (will return 402 Payment Required)
      const response = await fetch(`http://localhost:3002${endpoint}`, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
      });

      const data = await response.json();

      if (response.status === 402) {
        // This is the x402-flash working! Payment is required
        setPaymentStep("payment-required");
        setApiResponse({
          status: 402,
          data: data,
          paymentInfo: {
            amount: data.accepts?.[0]?.maxAmountRequired || "1000",
            asset: data.accepts?.[0]?.extra?.name || "USDC",
            network: data.accepts?.[0]?.network || "polygon-amoy",
            payTo: data.accepts?.[0]?.payTo || "Server Wallet",
          },
        });
      } else if (response.ok) {
        // Successful response (shouldn't happen without payment)
        setPaymentStep("success");
        setApiResponse({ status: response.status, data });
      } else {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
    } catch (err) {
      setPaymentStep("error");
      setApiResponse({
        status: 0,
        data: { error: err instanceof Error ? err.message : "Request failed" },
      });
    } finally {
      setLoading(false);
    }
  };

  const simulatePayment = async () => {
    setPaymentStep("processing");
    setLoading(true);

    // Simulate payment processing
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Now make the actual request with payment headers
    try {
      const paymentData = {
        x402Version: 1,
        scheme: "zap",
        network: "polygon-amoy",
        payload: {
          amount: apiResponse?.paymentInfo?.amount || "1000",
          asset: apiResponse?.paymentInfo?.asset || "USDC",
          signature: "0x" + "demo_signature_" + Date.now().toString(16),
          timestamp: Date.now().toString(),
        },
      };

      const paymentHeaders = {
        "X-Payment": btoa(JSON.stringify(paymentData)), // Base64 encode as expected by backend
        Accept: "application/json",
      };

      console.log("Making request with payment headers:", paymentHeaders);

      const response = await fetch(`http://localhost:3002${currentEndpoint}`, {
        method: "GET",
        headers: paymentHeaders,
      });

      const data = await response.json();

      if (response.ok) {
        setPaymentStep("success");
        setApiResponse({
          status: 200,
          data: {
            message: "✅ Payment successful! API access granted.",
            result: data,
            cost:
              (
                parseInt(apiResponse?.paymentInfo?.amount || "1000") / 1e6
              ).toFixed(3) + " USDC",
            timestamp: new Date().toISOString(),
          },
        });
      } else {
        throw new Error(`Payment failed: ${response.status}`);
      }
    } catch (error) {
      console.error("Payment request failed:", error);
      setPaymentStep("error");
      setApiResponse({
        status: 0,
        data: {
          error:
            "Payment processing failed. This is a demo - real implementation would handle blockchain payments.",
          details: error instanceof Error ? error.message : "Unknown error",
        },
      });
    }

    setLoading(false);
  };

  const resetDemo = () => {
    setPaymentStep("idle");
    setApiResponse(null);
    setCurrentEndpoint("");
    setLoading(false);
  };

  // Direct request with bypass for testing
  const makeDirectRequest = async (endpoint: string) => {
    setLoading(true);
    setPaymentStep("requesting");
    setCurrentEndpoint(endpoint);

    try {
      // Approach 1: Try with a simple bypass header
      let response = await fetch(`http://localhost:3002${endpoint}`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "X-BYPASS": "demo", // Custom bypass for demo purposes
        },
      });

      if (!response.ok) {
        // Approach 2: Try with mock payment headers (base64 encoded)
        const paymentData = {
          x402Version: 1,
          scheme: "zap",
          network: "polygon-amoy",
          payload: {
            amount: "1000",
            asset: "USDC",
            signature: "0x" + "demo_signature_" + Date.now().toString(16),
            timestamp: Date.now().toString(),
            paid: "true",
          },
        };

        const paymentHeaders = {
          "X-Payment": btoa(JSON.stringify(paymentData)), // Base64 encode as expected by backend
          Accept: "application/json",
        };

        response = await fetch(`http://localhost:3002${endpoint}`, {
          method: "GET",
          headers: paymentHeaders,
        });
      }

      const data = await response.json();

      if (response.ok) {
        setPaymentStep("success");
        setApiResponse({
          status: 200,
          data: {
            message: "✅ Direct request successful!",
            result: data,
            method: "Direct API call with payment headers",
          },
        });
      } else {
        setPaymentStep("error");
        setApiResponse({
          status: response.status,
          data: data,
        });
      }
    } catch (error) {
      setPaymentStep("error");
      setApiResponse({
        status: 0,
        data: {
          error: error instanceof Error ? error.message : "Request failed",
        },
      });
    }

    setLoading(false);
  };

  const getStatusColor = (step: typeof paymentStep) => {
    switch (step) {
      case "requesting":
        return "bg-blue-500";
      case "payment-required":
        return "bg-yellow-500";
      case "processing":
        return "bg-orange-500";
      case "success":
        return "bg-green-500";
      case "error":
        return "bg-red-500";
      default:
        return "bg-gray-300";
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40 relative overflow-hidden">
      {/* Background Elements */}
      <div className="absolute inset-0 bg-grid-slate-100 [mask-image:radial-gradient(ellipse_at_center,transparent_20%,black)] -z-10"></div>
      <div className="absolute -top-40 -right-40 h-80 w-80 bg-gradient-to-br from-blue-400 to-purple-600 rounded-full opacity-10 blur-3xl -z-10"></div>
      <div className="absolute -bottom-40 -left-40 h-80 w-80 bg-gradient-to-br from-pink-400 to-blue-600 rounded-full opacity-10 blur-3xl -z-10"></div>

      {/* Hero Section */}
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-16">
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-50 to-purple-50 border border-blue-200/50 rounded-full px-4 py-2 text-sm font-medium text-blue-700 mb-6">
            <div className="h-2 w-2 bg-blue-500 rounded-full animate-pulse"></div>
            Interactive Demo
          </div>
          <h1 className="text-4xl md:text-6xl font-bold bg-gradient-to-r from-gray-900 via-blue-900 to-purple-900 bg-clip-text text-transparent mb-6">
            Lightning-Fast
            <br />
            Micropayments for APIs
          </h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto leading-relaxed">
            Experience the future of API monetization with x402-flash. No
            settlement delays, sub-cent costs, and instant payment verification
            using Polygon Amoy testnet.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-16">
          {/* Main Demo Card */}
          <div className="lg:col-span-2">
            <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
              <CardHeader className="pb-6">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-3 text-2xl">
                    <div className="h-8 w-8 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                      <Globe className="h-4 w-4 text-white" />
                    </div>
                    Try x402 APIs
                  </CardTitle>
                  {!isConnected && (
                    <div className="flex items-center gap-2 bg-gradient-to-r from-amber-50 to-orange-50 text-amber-700 px-3 py-2 rounded-lg border border-amber-200/50">
                      <AlertTriangle className="h-4 w-4" />
                      <span className="text-sm font-medium">
                        Connect Wallet First
                      </span>
                    </div>
                  )}
                </div>
                <p className="text-gray-600 text-lg">
                  Select an endpoint to experience the x402-flash payment flow
                </p>
              </CardHeader>
              <CardContent className="space-y-8">
                {/* Standard Flow */}
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 bg-gradient-to-r from-blue-100 to-blue-200 rounded-full flex items-center justify-center">
                      <span className="text-sm font-bold text-blue-700">
                        402
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold text-gray-800">
                      Standard x402 Flow
                    </h3>
                    <div className="text-sm text-gray-500 bg-gray-100 px-2 py-1 rounded">
                      Request → 402 → Payment → Success
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Button
                      onClick={() => makeX402Request("/hello")}
                      disabled={loading}
                      className="h-20 flex-col gap-3 bg-gradient-to-br from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105 disabled:transform-none"
                    >
                      {loading && currentEndpoint === "/hello" ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : (
                        <Globe className="h-6 w-6" />
                      )}
                      <div>
                        <div className="font-semibold">/hello</div>
                        <div className="text-xs opacity-90">Greeting API</div>
                      </div>
                    </Button>
                    <Button
                      onClick={() => makeX402Request("/random")}
                      disabled={loading}
                      className="h-20 flex-col gap-3 bg-gradient-to-br from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 text-white shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105 disabled:transform-none"
                    >
                      {loading && currentEndpoint === "/random" ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : (
                        <Zap className="h-6 w-6" />
                      )}
                      <div>
                        <div className="font-semibold">/random</div>
                        <div className="text-xs opacity-90">Random Data</div>
                      </div>
                    </Button>
                  </div>
                </div>

                {/* Direct Flow */}
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 bg-gradient-to-r from-green-100 to-emerald-200 rounded-full flex items-center justify-center">
                      <CheckCircle className="h-4 w-4 text-green-700" />
                    </div>
                    <h3 className="text-lg font-semibold text-gray-800">
                      Direct Requests
                    </h3>
                    <div className="text-sm text-gray-500 bg-gray-100 px-2 py-1 rounded">
                      Pre-authenticated
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Button
                      onClick={() => makeDirectRequest("/hello")}
                      disabled={loading}
                      variant="outline"
                      className="h-16 flex-col gap-2 border-2 border-green-200 hover:bg-green-50 bg-gradient-to-br from-green-50/50 to-emerald-50/50 hover:border-green-300 transition-all duration-200"
                    >
                      {loading && currentEndpoint === "/hello" ? (
                        <Loader2 className="h-5 w-5 animate-spin text-green-600" />
                      ) : (
                        <CheckCircle className="h-5 w-5 text-green-600" />
                      )}
                      <span className="font-medium text-green-700">
                        Direct /hello
                      </span>
                    </Button>
                    <Button
                      onClick={() => makeDirectRequest("/random")}
                      disabled={loading}
                      variant="outline"
                      className="h-16 flex-col gap-2 border-2 border-green-200 hover:bg-green-50 bg-gradient-to-br from-green-50/50 to-emerald-50/50 hover:border-green-300 transition-all duration-200"
                    >
                      {loading && currentEndpoint === "/random" ? (
                        <Loader2 className="h-5 w-5 animate-spin text-green-600" />
                      ) : (
                        <CheckCircle className="h-5 w-5 text-green-600" />
                      )}
                      <span className="font-medium text-green-700">
                        Direct /random
                      </span>
                    </Button>
                  </div>
                  <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/50 rounded-xl p-4">
                    <div className="flex items-start gap-3">
                      <div className="h-6 w-6 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-xs font-bold text-blue-600">
                          💡
                        </span>
                      </div>
                      <div className="text-sm text-blue-800">
                        <strong className="font-semibold">
                          Direct requests
                        </strong>{" "}
                        include pre-encoded payment headers that simulate
                        successful payment verification, bypassing the 402 flow
                        for demonstration purposes.
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Payment Flow */}
            {paymentStep !== "idle" && (
              <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm mt-8">
                <CardHeader className="pb-6">
                  <CardTitle className="flex items-center gap-3 text-xl">
                    <div className="h-8 w-8 bg-gradient-to-r from-green-500 to-emerald-600 rounded-lg flex items-center justify-center">
                      <CreditCard className="h-4 w-4 text-white" />
                    </div>
                    Payment Flow Status
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-6">
                    {/* Payment Steps with enhanced UI */}
                    <div className="flex items-center gap-4 p-4 rounded-xl bg-gradient-to-r from-gray-50 to-slate-50 border border-gray-100">
                      <div className="relative">
                        <div
                          className={`h-12 w-12 rounded-full ${getStatusColor(
                            paymentStep
                          )} flex items-center justify-center shadow-lg transition-all duration-300`}
                        >
                          {paymentStep === "requesting" && (
                            <Loader2 className="h-6 w-6 text-white animate-spin" />
                          )}
                          {paymentStep === "payment-required" && (
                            <Banknote className="h-6 w-6 text-white" />
                          )}
                          {paymentStep === "processing" && (
                            <Loader2 className="h-6 w-6 text-white animate-spin" />
                          )}
                          {paymentStep === "success" && (
                            <CheckCircle className="h-6 w-6 text-white" />
                          )}
                          {paymentStep === "error" && (
                            <XCircle className="h-6 w-6 text-white" />
                          )}
                        </div>
                        {paymentStep === "processing" && (
                          <div className="absolute inset-0 h-12 w-12 rounded-full border-2 border-orange-300 animate-pulse"></div>
                        )}
                      </div>
                      <div>
                        <div className="font-semibold text-lg text-gray-800">
                          {paymentStep === "requesting" && "Making API Request"}
                          {paymentStep === "payment-required" &&
                            "Payment Required (402)"}
                          {paymentStep === "processing" && "Processing Payment"}
                          {paymentStep === "success" && "Payment Successful!"}
                          {paymentStep === "error" && "Request Failed"}
                        </div>
                        <div className="text-gray-600 text-sm">
                          {paymentStep === "requesting" &&
                            "Sending request to API endpoint..."}
                          {paymentStep === "payment-required" &&
                            "Server requesting micropayment"}
                          {paymentStep === "processing" &&
                            "Verifying payment on blockchain..."}
                          {paymentStep === "success" &&
                            "Transaction completed successfully"}
                          {paymentStep === "error" &&
                            "Something went wrong with the request"}
                        </div>
                      </div>
                    </div>

                    {/* Enhanced Payment Required Info */}
                    {paymentStep === "payment-required" &&
                      apiResponse?.paymentInfo && (
                        <div className="bg-gradient-to-br from-yellow-50 to-amber-50 border-2 border-yellow-200/50 rounded-2xl p-6 space-y-6 shadow-lg">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 bg-gradient-to-r from-yellow-500 to-amber-500 rounded-xl flex items-center justify-center">
                                <Banknote className="h-5 w-5 text-white" />
                              </div>
                              <div>
                                <h3 className="font-semibold text-lg text-yellow-900">
                                  Micropayment Required
                                </h3>
                                <p className="text-yellow-700 text-sm">
                                  Complete payment to access API data
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="bg-white/60 rounded-xl p-4 border border-yellow-200/50">
                              <div className="text-sm text-yellow-700 mb-1">
                                Payment Amount
                              </div>
                              <div className="text-2xl font-bold text-yellow-900">
                                {(
                                  parseInt(apiResponse.paymentInfo.amount) / 1e6
                                ).toFixed(3)}
                                <span className="text-lg ml-1">
                                  {apiResponse.paymentInfo.asset}
                                </span>
                              </div>
                              <div className="text-xs text-yellow-600 mt-1">
                                ≈ $
                                {(
                                  (parseInt(apiResponse.paymentInfo.amount) /
                                    1e6) *
                                  1
                                ).toFixed(4)}{" "}
                                USD
                              </div>
                            </div>
                            <div className="bg-white/60 rounded-xl p-4 border border-yellow-200/50">
                              <div className="text-sm text-yellow-700 mb-1">
                                Network
                              </div>
                              <div className="text-lg font-semibold text-yellow-900 capitalize">
                                {apiResponse.paymentInfo.network.replace(
                                  "-",
                                  " "
                                )}
                              </div>
                              <div className="text-xs text-yellow-600 mt-1">
                                Testnet (Free tokens available)
                              </div>
                            </div>
                          </div>

                          <Button
                            onClick={simulatePayment}
                            className="w-full h-14 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-[1.02]"
                            disabled={loading}
                          >
                            {loading ? (
                              <>
                                <Loader2 className="h-5 w-5 animate-spin mr-3" />
                                Processing Payment...
                              </>
                            ) : (
                              <>
                                <CreditCard className="h-5 w-5 mr-3" />
                                Simulate Payment & Continue
                              </>
                            )}
                          </Button>
                        </div>
                      )}

                    {/* Enhanced Reset/Try Again button */}
                    {(paymentStep === "success" || paymentStep === "error") && (
                      <Button
                        onClick={resetDemo}
                        variant="outline"
                        className="w-full h-12 border-2 border-gray-200 hover:bg-gray-50 hover:border-gray-300 transition-all duration-200"
                      >
                        <ArrowRight className="h-4 w-4 mr-2" />
                        Try Another Request
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Column - Response & Info */}
          <div className="space-y-8">
            {/* How it Works - Always visible */}
            <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
              <CardHeader className="pb-6">
                <CardTitle className="flex items-center gap-3 text-xl">
                  <div className="h-8 w-8 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center">
                    <Zap className="h-4 w-4 text-white" />
                  </div>
                  How x402-flash Works
                </CardTitle>
                <p className="text-gray-600">
                  Ultra-fast micropayments without blockchain settlement delays
                </p>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {/* Step by step process */}
                  <div className="relative">
                    <div className="absolute left-6 top-12 bottom-0 w-0.5 bg-gradient-to-b from-blue-200 via-yellow-200 to-green-200"></div>

                    <div className="space-y-8">
                      <div className="flex gap-4 relative">
                        <div className="flex-shrink-0 h-12 w-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl flex items-center justify-center shadow-lg">
                          <span className="text-lg font-bold text-white">
                            1
                          </span>
                        </div>
                        <div className="pt-2">
                          <h4 className="font-semibold text-gray-800 text-lg mb-1">
                            API Request
                          </h4>
                          <p className="text-gray-600">
                            Client makes request to x402-enabled endpoint
                          </p>
                        </div>
                      </div>

                      <div className="flex gap-4 relative">
                        <div className="flex-shrink-0 h-12 w-12 bg-gradient-to-br from-yellow-500 to-amber-600 rounded-xl flex items-center justify-center shadow-lg">
                          <span className="text-lg font-bold text-white">
                            2
                          </span>
                        </div>
                        <div className="pt-2">
                          <h4 className="font-semibold text-gray-800 text-lg mb-1">
                            Payment Required (402)
                          </h4>
                          <p className="text-gray-600">
                            Server responds with payment details and escrow
                            information
                          </p>
                        </div>
                      </div>

                      <div className="flex gap-4 relative">
                        <div className="flex-shrink-0 h-12 w-12 bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl flex items-center justify-center shadow-lg">
                          <span className="text-lg font-bold text-white">
                            3
                          </span>
                        </div>
                        <div className="pt-2">
                          <h4 className="font-semibold text-gray-800 text-lg mb-1">
                            Flash Payment
                          </h4>
                          <p className="text-gray-600">
                            Instant payment verification using pre-funded escrow
                            buffer
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Key Benefits */}
                  <div className="bg-gradient-to-br from-indigo-50 to-purple-50 rounded-2xl p-6 border border-indigo-100/50">
                    <h4 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
                      <div className="h-6 w-6 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center">
                        <span className="text-xs text-white">✨</span>
                      </div>
                      Key Benefits
                    </h4>
                    <div className="grid grid-cols-1 gap-3">
                      <div className="flex items-start gap-3">
                        <div className="h-2 w-2 bg-green-500 rounded-full mt-2"></div>
                        <div>
                          <strong className="text-gray-800">
                            No Settlement Delays
                          </strong>
                          <p className="text-sm text-gray-600">
                            Payments processed instantly
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <div className="h-2 w-2 bg-blue-500 rounded-full mt-2"></div>
                        <div>
                          <strong className="text-gray-800">
                            Sub-Cent Costs
                          </strong>
                          <p className="text-sm text-gray-600">
                            Perfect for micropayments
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <div className="h-2 w-2 bg-purple-500 rounded-full mt-2"></div>
                        <div>
                          <strong className="text-gray-800">
                            Testnet Ready
                          </strong>
                          <p className="text-sm text-gray-600">
                            Free testing with Polygon Amoy
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <div className="h-2 w-2 bg-orange-500 rounded-full mt-2"></div>
                        <div>
                          <strong className="text-gray-800">
                            Escrow Security
                          </strong>
                          <p className="text-sm text-gray-600">
                            Trustless payment verification
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* API Response - Only when there's a response */}
            {apiResponse && (
              <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
                <CardHeader className="pb-4">
                  <CardTitle className="flex items-center gap-3 text-xl">
                    <div
                      className={`h-8 w-8 rounded-lg flex items-center justify-center shadow-lg ${
                        apiResponse.status === 200
                          ? "bg-gradient-to-r from-green-500 to-emerald-600"
                          : apiResponse.status === 402
                          ? "bg-gradient-to-r from-yellow-500 to-amber-600"
                          : "bg-gradient-to-r from-red-500 to-rose-600"
                      }`}
                    >
                      {apiResponse.status === 200 && (
                        <CheckCircle className="h-4 w-4 text-white" />
                      )}
                      {apiResponse.status === 402 && (
                        <Banknote className="h-4 w-4 text-white" />
                      )}
                      {apiResponse.status !== 200 &&
                        apiResponse.status !== 402 && (
                          <XCircle className="h-4 w-4 text-white" />
                        )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        API Response
                        <Badge
                          className={`${
                            apiResponse.status === 200
                              ? "bg-green-100 text-green-800 border-green-200"
                              : apiResponse.status === 402
                              ? "bg-yellow-100 text-yellow-800 border-yellow-200"
                              : "bg-red-100 text-red-800 border-red-200"
                          }`}
                        >
                          {apiResponse.status === 0
                            ? "ERROR"
                            : `HTTP ${apiResponse.status}`}
                        </Badge>
                      </div>
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div
                    className={`rounded-2xl p-6 border-2 shadow-inner ${
                      apiResponse.status === 200
                        ? "bg-gradient-to-br from-green-50 to-emerald-50 border-green-200/50"
                        : apiResponse.status === 402
                        ? "bg-gradient-to-br from-yellow-50 to-amber-50 border-yellow-200/50"
                        : "bg-gradient-to-br from-red-50 to-rose-50 border-red-200/50"
                    }`}
                  >
                    <pre className="text-sm overflow-x-auto whitespace-pre-wrap font-mono bg-white/60 rounded-xl p-4 border border-gray-200/50">
                      {JSON.stringify(apiResponse.data, null, 2)}
                    </pre>
                  </div>
                  {apiResponse.status === 200 && (
                    <div className="mt-4 flex items-center gap-2 text-green-700 bg-green-50 px-3 py-2 rounded-lg border border-green-200/50">
                      <CheckCircle className="h-4 w-4" />
                      <span className="text-sm font-medium">
                        Request completed successfully!
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
