import Stripe from "stripe";

let currentStripe = null;

export function __setStripeForTests(mockStripe) {
  currentStripe = mockStripe;
}

export function __resetStripeForTests() {
  currentStripe = null;
}

function getOrCreateStripe() {
  if (!currentStripe) {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      throw new Error("Missing STRIPE_SECRET_KEY environment variable");
    }
    currentStripe = new Stripe(secretKey, {
      apiVersion: "2024-06-20"
    });
  }
  return currentStripe;
}

function validatePayload(payload) {
  if (payload === null || payload === undefined || typeof payload !== "object") {
    throw new Error("payload must be an object");
  }

  if (!Number.isInteger(payload.amount) || payload.amount <= 0) {
    throw new Error(
      "payload.amount is required and must be a positive integer in the smallest currency unit (e.g., cents)"
    );
  }

  const currency =
    payload.currency && typeof payload.currency === "string"
      ? payload.currency.toLowerCase()
      : "usd";
  if (!/^[a-z]{3}$/.test(currency)) {
    throw new Error("payload.currency must be a 3-letter ISO currency code");
  }

  return { currency };
}

export async function createPaymentIntent(payload) {
  const { currency } = validatePayload(payload);

  const metadata =
    payload.metadata && typeof payload.metadata === "object"
      ? payload.metadata
      : undefined;

  const stripe = getOrCreateStripe();

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount: payload.amount,
      currency,
      metadata
    });

    return {
      paymentId: paymentIntent.id,
      clientSecret: paymentIntent.client_secret,
      amount: paymentIntent.amount,
      currency: paymentIntent.currency,
      provider: "stripe"
    };
  } catch (error) {
    if (error && typeof error === "object" && "message" in error) {
      throw new Error(error.message);
    }
    throw error;
  }
}
