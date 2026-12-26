# SEO release and maintenance

The site is currently in preview-only mode. Do not activate checkout or change the product status as part of this SEO release.

## After merging and confirming the production deployment

1. Open https://search.google.com/search-console and add a Domain property for `shopwhattogift.in`. Copy the DNS TXT record shown by Google into the domain's DNS manager (do not replace the existing GitHub Pages A/CNAME records). Verify after DNS propagation.
2. Ensure the canonical hostname serves these pages over HTTPS. Verify `https://shopwhattogift.in/robots.txt` and `https://shopwhattogift.in/sitemap.xml` return HTTP 200 and that www and legacy GitHub Pages URLs redirect or consolidate to the canonical domain.
3. In Search Console, open Sitemaps and submit `https://shopwhattogift.in/sitemap.xml`. Use URL Inspection, test live URL and request indexing for the home page and the three product preview pages. Monitor Page indexing, Performance and Core Web Vitals; ranking and indexing are not guaranteed.
4. Test homepage site-name and organization markup and the three breadcrumb lists with https://search.google.com/test/rich-results and https://validator.schema.org/. Test the social previews using a link sharing debugger. The JPEG social images are conversions of the existing artwork, not new designs.

## Merchant Center (only list products when purchasable)

- Open https://merchants.google.com/, set the actual business name, country India, currency INR; verify and claim the canonical website. Complete accurate business/contact information, return and shipping settings. Confirm the site's policy pages, business address/contact and live checkout are ready.
- Keep products out of the feed while purchases are paused. After relaunch, use the product-specific canonical URLs, real image URLs, actual prices, stable IDs, accurate availability and shipping, and only genuine identifiers where assigned. Confirm the digital journal's eligibility before submitting (downloadable digital content may be restricted).
- Add Product and Offer JSON-LD only when the product pages accurately reflect verified availability, pricing and actual purchase functionality. No reviews, ratings or stock status are fabricated. Do not infer inventory from the dormant checkout catalogue.
- Enable eligible free listings, review Merchant Center diagnostics, and resolve mismatches before submitting products for listing.

## Updating the catalogue

Maintain the homepage product cards, individual product page content, canonical URL, OG metadata, social image, sibling navigation and sitemap together. Update launch/preview wording on all public pages during relaunch. Keep the cart and shortlist noindexed and out of the sitemap. Do not create thin category pages before there is useful content or actual catalogue inventory.

Official documentation: https://developers.google.com/search/docs/specialty/ecommerce/designing-a-url-structure-for-ecommerce-sites ; https://support.google.com/webmasters/answer/10351509 ; https://support.google.com/merchants/answer/4752265 .
