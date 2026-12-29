# Storefront launch candidate — 29 December 2026

The redesigned storefront is ready for a controlled preview. It is deliberately not a declaration that production payments, inventory or fulfilment are ready. The original production Worker, test Worker, private database, and existing policies are preserved.

## Storefront settings and launch gates

- Catalog: three approved products, ₹149 / ₹299 / ₹49 in assets/checkout-catalog.js. Server prices remain fixed in payments/live-worker.mjs and must be kept in sync.
- Intended flat physical shipping: ₹50 (5000 paise), digital-only shipping ₹0. Checkout rejects a mismatched shipping fee. COD final total strictly less than ₹300, physical-only. No actual discount codes are approved yet; no client-side discount is applied.
- Keep LIVE_CHECKOUT_ENABLED=false, COD_ENABLED=false and fulfilment flags disabled until readiness is confirmed. No preview product is represented as in stock.
- The account has a production Worker (with encrypted key material, webhook secret and D1 binding); actual Razorpay activation, webhook and payment capture are NOT verified by inspection. Never enter secrets in the repository.
- Before enabling commerce: migrate the site to a commercial-compatible host such as Cloudflare Pages, configure custom domain and verified STORE_ORIGIN. GitHub Pages is nontransactional. Confirm the merchant account is activated and verified for the store domain. 
- Confirm seller correspondence address, customer support phone, legal disclosures, current GST status and geographical fulfilment/tax obligations with a qualified professional. Existing pre-launch policy pages intentionally remain in force for the preview. Finalize before public checkout. India-only shipping is the intended scope, not a promise of nationwide serviceability.
- Confirm actual available physical stock quantities, shipping PIN code coverage, delivery estimates, COD operations, and accurate inventory enforcement. Existing backend limits quantity but does not track total stock across orders, so it is NOT production inventory-safe yet. Disable sold-out products and implement durable inventory reservations before launch.
- Confirm digital ZIP availability and private download or owner-managed delivery workflow. No automatic order emails/WhatsApp dispatch are implemented.
- Run Razorpay sandbox success, failure and interrupted-payment tests, verify server signature/capture/webhook and private order persistence; test authorized real purchase ONLY with merchant owner/customer approval (not a self-payment).
- Creator applications retain the existing Google Forms link; contact form generates a mail draft, does not collect data on the website server. No form submission is sent without the visitor sending their own email.
- GA4 remains opt-in and ecommerce events use product details only, with random analytics transaction identifier, not actual order/payment refs. No email, phone, physical address or form contents are sent to analytics.
