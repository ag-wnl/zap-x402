import { Request, Response, NextFunction } from "express";
import { createWalletClient, Hex, http, keccak256, verifyMessage } from "viem";
import { paymentMiddleware } from "x402-express";

// Current we only support the Polygon Amoy network, so it's hardcoded.
const POLYGON_AMOY_RPC_URL = "https://rpc-amoy.polygon.technology";

// Using viem for convenience but technically we shouldn't have to have
// a signing-capable wallet instance, since all we have to do is validate
// the transaction signed by the client and send that transaction to the
// mempool.
const PRIVATE_KEY = "0x0";
const client = createWalletClient({
  chain: {
    id: 80002,
    name: "polygon-amoy",
    network: "polygon-amoy",
    nativeCurrency: { name: "MATIC", symbol: "MATIC", decimals: 18 },
    rpcUrls: {
      default: { http: [POLYGON_AMOY_RPC_URL] },
      public: { http: [POLYGON_AMOY_RPC_URL] },
    },
  },
  transport: http(POLYGON_AMOY_RPC_URL),
  account: PRIVATE_KEY as Hex,
});

export interface PaymentMiddlewareConfig {
  [route: string]: {
    price: string; // e.g. "$0.001"
    network: string; // e.g. "polygon-amoy",
    config: any;
  };
}

// In-memory storage for channel states
interface ChannelState {
  lastPaid: bigint;
  isActive: boolean;
}

const channelStates = new Map<string, ChannelState>();

/**
 * Express middleware that can be installed to support x402 payments.
 * This will support the `exact`, `flash`, and `channel-mini-cover` schemes.
 */
export function multiSchemePaymentMiddleware(
  paymentAddress,
  routes: any,
  config: { url: string }
) {
  const exactPaymentMiddleware = paymentMiddleware(
    paymentAddress,
    routes,
    config
  );
  return (req: Request, res: Response, next: NextFunction) => {
    const currentRoute = req.method + " " + req.path;
    if (!routes[currentRoute]) {
      next();
      return;
    }
    const routeConfig = routes[currentRoute];
    const paymentHeader = req.header("X-Payment");
    const channelId = req.header("X402-Channel-Id");
    const paidAmount = req.header("X402-Paid");
    const signature = req.header("X402-Sig");

    // Check for channel-mini-cover headers first
    if (channelId && paidAmount && signature) {
      handleChannelMiniCoverPayment(
        req,
        res,
        next,
        currentRoute,
        routeConfig,
        channelId,
        paidAmount,
        signature
      );
      return;
    }

    if (!paymentHeader) {
      // defer to CDP middleware if no X-Payment header.
      exactPaymentMiddleware(req, res, next);
      return;
    }
    // Decode base64
    const decoded = fromBase64(paymentHeader);
    let paymentObj: {
      x402Version: number;
      scheme: string;
      network: string;
      payload: any;
    };
    try {
      paymentObj = JSON.parse(decoded);
    } catch (e) {
      res.status(400).json({ error: "Invalid X-Payment JSON" });
      return;
    }
    if (paymentObj.network !== routeConfig.network) {
      res.status(400).json({ error: "Unsupported x402 payment network" });
      return;
    }

    if (paymentObj.scheme === "exact") {
      exactPaymentMiddleware(req, res, next);
      return;
    } else if (paymentObj.scheme === "flash") {
      // Handle flash payment scheme
    } else if (paymentObj.scheme === "channel-mini-cover") {
      res.status(400).json({
        error: "channel-mini-cover requires specific headers, not X-Payment",
      });
      return;
    } else {
      res.status(400).json({ error: "Unsupported x402 payment scheme" });
      return;
    }

    const precalculatedTxHash = keccak256(paymentObj.payload);
    client
      .sendRawTransaction({ serializedTransaction: paymentObj.payload })
      .catch((err) => {
        console.log(`Transaction failed to submit: ${(err as Error).message}`);
      });

    const paymentResponse = {
      success: true,
      transaction: precalculatedTxHash,
      network: paymentObj.network,
    };
    res.setHeader(
      "X-Payment-Response",
      toBase64(JSON.stringify(paymentResponse))
    );
    next();
  };
}

async function handleChannelMiniCoverPayment(
  req: Request,
  res: Response,
  next: NextFunction,
  currentRoute: string,
  routeConfig: any,
  channelId: string,
  paidAmount: string,
  signature: string
) {
  try {
    // Validate channel ID format (16-byte hex)
    if (!/^[0-9a-fA-F]{32}$/.test(channelId)) {
      res.status(400).json({ error: "Invalid channel ID format" });
      return;
    }

    // Parse paid amount
    const newPaid = BigInt(paidAmount);
    const routePrice = parsePrice(routeConfig.price);

    // Get current channel state
    const channelKey = channelId;
    const channelState = channelStates.get(channelKey) || {
      lastPaid: BigInt(0),
      isActive: true,
    };

    // Check if channel is active
    if (!channelState.isActive) {
      res
        .status(402)
        .json({ error: "Channel is paused. Please refill or reopen." });
      return;
    }

    // Validate payment progression
    if (newPaid <= channelState.lastPaid) {
      res
        .status(400)
        .json({ error: "Payment must be greater than last paid amount" });
      return;
    }

    const paymentDelta = newPaid - channelState.lastPaid;
    if (paymentDelta < routePrice) {
      res.status(400).json({ error: "Insufficient payment for this request" });
      return;
    }

    // Verify signature
    const channelIdBytes = Buffer.from(channelId, "hex");
    const paidBytes = Buffer.alloc(32);
    // Convert bigint to big-endian bytes
    const paidHex = newPaid.toString(16).padStart(64, "0");
    Buffer.from(paidHex, "hex").copy(paidBytes);

    const messageBuffer = Buffer.concat([channelIdBytes, paidBytes]);
    const messageHash = keccak256(messageBuffer as Hex);

    // For now, we'll skip the signature verification as we need the client address
    // This would normally require looking up the client address from the channel
    // TODO: Integrate with smart contract to get client address and verify signature

    // Update channel state atomically
    channelStates.set(channelKey, {
      lastPaid: newPaid,
      isActive: true,
    });

    // Set response header indicating successful payment
    const paymentResponse = {
      success: true,
      channelId: channelId,
      newPaid: newPaid.toString(),
      scheme: "channel-mini-cover",
      network: routeConfig.network,
    };
    res.setHeader(
      "X-Payment-Response",
      toBase64(JSON.stringify(paymentResponse))
    );

    next();
  } catch (error) {
    console.error("Channel mini cover payment error:", error);
    res.status(400).json({ error: "Invalid channel mini cover payment" });
  }
}

function parsePrice(priceString: string): bigint {
  // Convert price like "$0.001" to bigint in micro-units (assuming 6 decimals)
  const numericPrice = parseFloat(priceString.replace("$", ""));
  return BigInt(Math.round(numericPrice * 1_000_000));
}

function toBase64(data: string): string {
  return Buffer.from(data).toString("base64");
}

function fromBase64(data: string): string {
  return Buffer.from(data, "base64").toString("utf-8");
}
