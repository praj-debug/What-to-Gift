# What to Gift — staged production checkout
**Not yet live.** GitHub Pages remains a non-transactional catalogue and checkout preview (its terms prohibit ecommerce hosting). Deploy the commercial storefront to Cloudflare Pages, add its URL to Razorpay, and obtain verification before enabling checkout. The original test checkout is preserved for test mode. Never enable live payment until merchant activation, fulfilment and the checklist below are confirmed.

## Products
- 2027 — The Year I Become Her: ₹149
- Twelve Little Futures: ₹299
- The Little Reset: ₹49 (digital)
- Physical orders have a flat per-order shipping fee configured in the backend; digital-only checkout is free of shipping. All prices are calculated in paise by the server. Concept products cannot be paid for online.

## Create a separate Cloudflare Worker
Use the separate production Worker `what-to-gift-payments-live` (do not replace the testing Worker). Use `payments/live-worker.mjs`. Create a private D1 database (for example `wtg-live-orders`), apply `payments/schema.sql` and `payments/cod-migration.sql` in its console, and bind it to the Worker as `DB`. Do not make an order table or customer information public. The merchant may view orders in the private D1 dashboard, e.g. `SELECT reference, status, amount, created_at, paid_at, details FROM orders WHERE status='paid' ORDER BY paid_at DESC;`. Restrict account access; details include personal data. Set a retention/deletion procedure for order data.

## Configure settings privately
In Razorpay India dashboard switch to Live Mode, generate API keys and confirm account can accept payments for the store domain. Use automatic capture (confirm with the account owner). Enter the following on the **new Worker** under Settings → Variables and Secrets. Secret values must be typed directly into Cloudflare; do not send them in chat or commit them.

| Name | Value |
|---|---|
| STORE_ORIGIN | Exact verified commercial storefront HTTPS origin, such as https://your-store.pages.dev (no path) |
| RAZORPAY_KEY_ID | Live Key ID, starting with rzp_live_ |
| RAZORPAY_KEY_SECRET | Secret (Razorpay Live Key Secret) |
| RAZORPAY_WEBHOOK_SECRET | Secret (separate random webhook secret) |
| LIVE_CHECKOUT_ENABLED | false until launch checks pass |
| COD_ENABLED | false until COD fulfilment is confirmed |
| COD_LIMIT_BASIS | total (final payable total below ₹300), or subtotal only with owner approval |
| PHYSICAL_FULFILMENT_ENABLED | false until shipping zones, prices, stock and dispatch are confirmed |
| SHIPPING_FEE_PAISE | 0 (free shipping; owner confirmed) |
| PHYSICAL_DELIVERY_LABEL | customer-visible, approved delivery timeline/coverage |
| DIGITAL_FULFILMENT_ENABLED | false until actual delivery works |
| DIGITAL_DELIVERY_MODE | download or manual |
| DIGITAL_DELIVERY_LABEL | customer-visible, approved download/email delivery expectation |

For **automatic download**, use private Workers KV without R2 activation: create a Workers KV namespace, bind to the production Worker as `DIGITAL_KV`, set `DIGITAL_UPLOAD_ENABLED=true` and set `DIGITAL_UPLOAD_TOKEN` as a secret with a new random token of at least 32 characters. Visit `/admin/upload-journal` on the Worker, enter that token, and upload the original verified Little Reset ZIP. The backend validates its exact bytes. After success, set `DIGITAL_UPLOAD_ENABLED=false` and remove the upload token. Alternatively, use private R2 bound as `DIGITAL_FILES` with the object `little-reset.zip`. Keep public access disabled. A live digital order cannot be created if the file is absent. The download endpoint rechecks captured payment and refunds, and streams the ZIP only after verifying the private order reference. Customer should retain the order reference for support. Consider expiring/reissuing download links and operational support before a broader launch.
For **manual** delivery, maintain an owner-monitored paid-order queue and a clearly stated delivery time. Do not switch on digital payment until the actual process is approved.

## Webhook
In Razorpay Live Mode, configure the new HTTPS Worker URL plus `/webhook`, select `payment.captured` and `order.paid`, and privately enter the same webhook secret in Razorpay and Cloudflare. This endpoint verifies the signature over the raw request, reconciles amount/currency/order and actual capture with Razorpay's APIs, and records one paid order. The browser also verifies payment server-side. Fulfil only captured, non-refunded orders. Refunds and chargebacks require merchant reconciliation; this candidate does not automate those. Monitor webhook failures.

## Configure and release
1. Leave the main branch unchanged while deploying and checking the production Worker. Ensure the Worker rejects unauthorized origins, verifies payment signatures, and stores order details before Checkout opens.
2. A basic per-IP rate limit is included for order creation; assess and configure additional bot prevention as needed; configure a privacy/retention policy, support contact, refunds/cancellation, inventory, shipping coverage/timeline, and order notification/fulfilment procedures. CORS alone is not authentication or rate limiting. Confirm no checkout can charge for unavailable stock. The candidate limits physical quantities to 20 and digital to one per order; replace with confirmed inventory constraints.
3. Confirm actual fees and policies; set fulfilment flags and `LIVE_CHECKOUT_ENABLED=true` only when the merchant is ready. The production Worker origin is already set in `assets/razorpay-config.js`; leave the test API configuration intact. Set `STORE_ORIGIN` to the new commercial domain after its verification and deploy the updated Worker code. The public site stays in preview if the endpoint is blank, unavailable or disabled. Update product descriptions/footer and customer-facing policy texts to reflect approved launch details.
4. Verify test mode with the existing test integration. This live candidate's unit test runs without real transactions: `node payments/live-worker.test.mjs` (Node 24+). Once merchant access is ready, perform an owner-authorized low-value live checkout end-to-end, verify capture, webhook, durable order, buyer email/actual delivery and refund/support operations. No assistant-created real payments are part of this stage.
5. Publish the catalogue preview to GitHub Pages if desired, but do not enable transactions there. Deploy the same code to a commercial-compatible Cloudflare Pages project and verify the approved store domain end-to-end.

## Known limitations
This is a staged implementation, not a deployed or security-audited production system. COD orders are stored separately in `cod_orders`, are not marked paid, and require manual confirmation and payment collection on delivery. The customer communication preference is stored; no automatic email/WhatsApp sending is implemented. Manual owner operations remain necessary for physical stock management and shipping, refunds, notifications, reconciliation of non-captured attempts, payment-window abandonment, expired order creation and customer support. No live API credentials, private product assets, database, webhook or payment transaction have been connected in this branch. Before public use, test real browser checkout, failure and recovery paths and download on desktop/mobile.
