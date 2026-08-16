import assert from "node:assert/strict";
import { createPaymentIntent } from "../services/paymentService.js";

const testFlag = process.env.RUN_STRIPE_INTEGRATION_TEST === "1";
const hasSecretKey = typeof process.env.STRIPE_SECRET_KEY === "string" && process.env.STRIPE_SECRET_KEY.length > 0;

if (!testFlag || !hasSecretKey) {
  console.log("SKIP: Stripe integration smoke test (set RUN_STRIPE_INTEGRATION_TEST=1 and STRIPE_SECRET_KEY to run)");
  process.exit(0);
}

const tests = [
  {
    name: "createPaymentIntent creates a test-mode PaymentIntent against Stripe API",
    run: async () => {
      const result = await createPaymentIntent({
        amount: 100,
        currency: "usd",
        metadata: { integrationTest: "true" }
      });

      assert.ok(result.paymentId && result.paymentId.startsWith("pi_"), `expected paymentIntent id, got ${result.paymentId}`);
      assert.ok(result.clientSecret && result.clientSecret.startsWith(result.paymentId), "expected clientSecret");
      assert.strictEqual(result.amount, 100);
      assert.strictEqual(result.currency, "usd");
      assert.strictEqual(result.provider, "stripe");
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

if (failed) {
  console.log(`\n${failed} integration test(s) failed.`);
  process.exitCode = 1;
} else {
  console.log("\nAll Stripe integration smoke tests passed.");
}
