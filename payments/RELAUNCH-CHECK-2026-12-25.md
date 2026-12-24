# Relaunch verification - 25 December 2026

## Passed locally
- node payments/worker.test.mjs: server prices, quantity validation, concept exclusion, origin check, missing secret rejection, signed context, mismatched signatures/orders/amounts, captured versus authorised payments.
- node payments/live-worker.test.mjs: production gate, server prices and shipping, fulfilment flags, valid origin, idempotent order creation, capture and webhook signature checks, duplicate webhook handling, refund verification, private digital download gate, COD validation and persistence.
- All payment tests used mocked Razorpay responses and an in-memory database. No transaction was created on Razorpay.
- All seven original WebP image files decode successfully; three primary images (logo and two covers) total 108,972 bytes; all seven total 269,040 bytes. This excludes HTML/CSS, fonts and network overhead. Preview images use lazy loading, and mobile breakpoints are present.
- Local relative links and required viewport tags checked on the homepage, four policy pages, cart and shortlist. No payment checkout is exposed by the preview pages.

## Not yet verified / release gates
- Actual mobile rendering, Lighthouse or web-vitals timing: local Chromium executable was unavailable. File and static markup checks are not a substitute for physical-device or rendered lab performance testing.
- Actual deployed Razorpay / Worker status, dashboard transaction capture, refund operations, webhook transport, and checkout failure/recovery were not verified. The live config endpoint was not accessible through the available tools. Test mode must be exercised using authorised test keys and a separate staging storefront; use the official Razorpay sandbox only, with no real funds.
- Before reopening: confirm actual inventory, courier/dispatch and serviceable PIN codes, charges, seller address, phone and grievance details; add a private data retention and deletion process; obtain payment account and domain verification; move transactions to a commercial-compatible host. GitHub Pages should remain a non-transactional project preview.
- Review and finalise the public pre-launch policy pages, especially legally required seller/contact disclosures, with an appropriately qualified professional. No online orders are enabled by this release.
- Creator onboarding: run creator-onboarding/setup-google-form.gs in the store's Google account and test a dummy form submission in the linked private response Sheet; then replace the temporary email fallback with the published respondent URL.

## References
- https://consumeraffairs.gov.in/public/upload/files/E%20commerce%20rules_1732703966.pdf
- https://egazette.gov.in/WriteReadData/2026/276125.pdf
- https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf
- https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps
- https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features
