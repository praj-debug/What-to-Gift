# Razorpay Test Mode setup — What to Gift

This integration is intentionally a test-only sandbox. The regular shop and its existing COD preview are unchanged. No real order, dispatch, fulfilment, shipping fee or customer information is collected by the backend. The three priced products (calendar ₹149, Twelve Little Futures ₹299 and The Little Reset ₹49) can be tested; concept gifts are excluded. Cart quantities are validated and prices are recalculated on the server.

## Deploy the free-tier Worker

1. Sign in at https://dash.cloudflare.com/ and open Workers & Pages. Create a Worker named `what-to-gift-payments-test` (choose a basic Worker / Hello World, not a paid plan).
2. Deploy the starter Worker. Open Edit code, replace it with the complete contents of `payments/worker.mjs` in this repo, and deploy.
3. Under the Worker's Settings → Variables and Secrets, Add a **Secret** with name `RAZORPAY_KEY_SECRET`. Paste the Razorpay **test** key secret privately there, then deploy. Do not put the secret in GitHub, the HTML, or a screenshot. The public test Key ID is already configured on both sides. Because the prior secret was shared, rotating it is strongly recommended; if the Key ID changes, update both source files before deploying.
4. Copy your deployed HTTPS `*.workers.dev` origin (no path). Set `window.WTG_TEST_PAYMENT_API` in `assets/razorpay-config.js` to that exact origin, then commit. The origin is public, not a credential.
5. In Razorpay Test Mode, confirm automatic payment capture is configured. Open https://praj-debug.github.io/What-to-Gift/?razorpay-test=1 — the test button only appears on final-cart review with this flag. The ordinary storefront stays in preview mode.

## Test checklist

- Add one calendar: verify ₹149 (14,900 paise), or two: ₹298.
- Add the ₹299 futures set: verify combined subtotal.
- Add a concept item: test payment disabled; remove it to continue.
- Complete a simulated payment using Razorpay's official test details, never a real card: https://razorpay.com/docs/payments/payments/test-card-details/
- Verify the captured payment and paid order in Razorpay's Test Mode dashboard. Confirm the website reports a verified **test** payment and the cart remains intact.
- Close/fail checkout and confirm the cart remains unchanged. If verification is unavailable, use Retry test payment verification without paying again. If the page reloads after checkout, reconcile the transaction in the Razorpay dashboard instead of paying again.
- Check the regular URL and COD preview.

## Security and scope

The Worker accepts only the store origin in browsers, uses a server-side catalog, creates INR orders, authenticates requests to Razorpay with the backend secret, and verifies the Razorpay HMAC with a signed server order context. It additionally checks the captured payment and paid order through Razorpay APIs, including currency, amount, order ID and test marker. Never ship from this demo. Browser origin restrictions are not authentication; public test endpoints can be called outside a browser. Disable/delete the Worker when not testing or apply rate limits if exposing it for extended periods. No database/webhook reconciliation is included; test status is displayed for the current checkout only. The code rejects non-test Key IDs by design. Before any production launch, implement durable orders, customer and delivery details, shipping and stock checks, access controls/rate limiting, webhook reconciliation, idempotent fulfilment, and new live credentials and review security. COD remains a preview, not a real order submission.

Official docs: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps and https://developers.cloudflare.com/workers/configuration/environment-variables/


## Standalone sandbox during the storefront pause
After deploying this version to the existing **what-to-gift-payments-testcopy** Worker, open https://what-to-gift-payments-testcopy.prajumane114.workers.dev/sandbox . This self-contained test page uses the same-origin test backend, never creates a live payment, never collects customer data in the store backend, and does not create fulfilment orders. Use official test payment details only. The test checkout checks amounts and capture and allows verification retries; cart quantity caps are 20 physical copies and 1 digital copy. Keep the commercial storefront closed until live readiness is confirmed. A public test-only endpoint is not a private or authenticated environment; deactivate the Worker when not testing or arrange access controls. The configuration endpoint shows presence of credentials, not whether they authenticate with Razorpay.
