import assert from "node:assert/strict";
import {
  createPaymentIntent,
  __setStripeForTests,
  __resetStripeForTests
} from "../services/paymentService.js";

const originalSecretKey = process.env.STRIPE_SECRET_KEY;

function withMockedStripe(mockCreateImpl, testFn) {
  const createFn = async (...args) => {
    createFn.mock.calls.push(args);
    return mockCreateImpl(...args);
  };
  createFn.mock = { calls: [] };

  const mockStripe = { paymentIntents: { create: createFn } };
  __setStripeForTests(mockStripe);

  try {
    return testFn({ mockStripe, createFn });
  } finally {
    __resetStripeForTests();
  }
}

const tests = [
  {
    name: "createPaymentIntent creates a PaymentIntent with validated amount, currency, and metadata",
    run: async () => {
      process.env.STRIPE_SECRET_KEY = "sk_test_123";

      await withMockedStripe(
        async ({ amount, currency, metadata }) => ({
          id: "pi_123",
          client_secret: "pi_123_secret_456",
          amount,
          currency,
          metadata: metadata || {}
        }),
        async ({ mockStripe }) => {
          const result = await createPaymentIntent({
            amount: 2000,
            currency: "eur",
            metadata: { orderId: "123" }
          });

          assert.strictEqual(result.paymentId, "pi_123");
          assert.strictEqual(result.clientSecret, "pi_123_secret_456");
          assert.strictEqual(result.amount, 2000);
          assert.strictEqual(result.currency, "eur");
          assert.strictEqual(result.provider, "stripe");
          assert.ok(mockStripe.paymentIntents.create.mock && Array.isArray(mockStripe.paymentIntents.create.mock.calls));
          assert.strictEqual(mockStripe.paymentIntents.create.mock.calls.length, 1);
          assert.deepStrictEqual(mockStripe.paymentIntents.create.mock.calls[0][0], {
            amount: 2000,
            currency: "eur",
            metadata: { orderId: "123" }
          });
        }
      );
    }
  },
  {
    name: "createPaymentIntent defaults currency to usd and omits metadata when not provided",
    run: async () => {
      process.env.STRIPE_SECRET_KEY = "sk_test_123";

      await withMockedStripe(
        async ({ amount, currency, metadata }) => ({
          id: "pi_default",
          client_secret: "pi_default_secret",
          amount,
          currency,
          metadata: metadata || {}
        }),
        async ({ mockStripe }) => {
          const result = await createPaymentIntent({ amount: 500 });

          assert.strictEqual(result.paymentId, "pi_default");
          assert.strictEqual(result.currency, "usd");
          assert.deepStrictEqual(mockStripe.paymentIntents.create.mock.calls[0][0], {
            amount: 500,
            currency: "usd",
            metadata: undefined
          });
        }
      );
    }
  },
  {
    name: "createPaymentIntent throws for missing amount",
    run: async () => {
      process.env.STRIPE_SECRET_KEY = "sk_test_123";

      let threw = false;
      try {
        await createPaymentIntent({});
      } catch (error) {
        threw = true;
        assert.ok(error instanceof Error);
        assert.ok(error.message.includes("payload.amount is required"));
      }
      assert.ok(threw, "expected error for missing amount");
    }
  },
  {
    name: "createPaymentIntent throws for non-positive amount",
    run: async () => {
      process.env.STRIPE_SECRET_KEY = "sk_test_123";

      let threw = false;
      try {
        await createPaymentIntent({ amount: 0 });
      } catch (error) {
        threw = true;
        assert.ok(error.message.includes("payload.amount is required"));
      }
      assert.ok(threw, "expected error for zero amount");

      threw = false;
      try {
        await createPaymentIntent({ amount: -10 });
      } catch (error) {
        threw = true;
        assert.ok(error.message.includes("payload.amount is required"));
      }
      assert.ok(threw, "expected error for negative amount");
    }
  },
  {
    name: "createPaymentIntent throws for non-object payload",
    run: async () => {
      process.env.STRIPE_SECRET_KEY = "sk_test_123";

      let threw = false;
      try {
        await createPaymentIntent(null);
      } catch (error) {
        threw = true;
        assert.ok(error.message.includes("payload must be an object"));
      }
      assert.ok(threw, "expected error for null payload");
    }
  },
  {
    name: "createPaymentIntent preserves Stripe error messages",
    run: async () => {
      process.env.STRIPE_SECRET_KEY = "sk_test_123";

      await withMockedStripe(
        async () => {
          const error = new Error("Your card was declined.");
          error.type = "StripeCardError";
          throw error;
        },
        async () => {
          let threw = false;
          try {
            await createPaymentIntent({ amount: 1000 });
          } catch (error) {
            threw = true;
            assert.strictEqual(error.message, "Your card was declined.");
          }
          assert.ok(threw, "expected Stripe error to be preserved");
        }
      );
    }
  }
];

let failed = 0;

for (const t of tests) {
  try {
    await t.run();
    console.log(`OK: ${t.name}`);
  } catch (error) {
    failed++;
    console.error(`FAIL: ${t.name}`);
    console.error(error);
  }
}

process.env.STRIPE_SECRET_KEY = originalSecretKey;
__resetStripeForTests();

if (failed) {
  console.log(`\n${failed} test(s) failed.`);
  process.exitCode = 1;
} else {
  console.log("\nAll payment service tests passed.");
}
