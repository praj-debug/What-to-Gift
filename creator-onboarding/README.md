# Creator onboarding setup
The public preview currently uses an email fallback. The Google Form and spreadsheet have not been created yet because Google account access is required.

1. Sign in to the store's Google account (connect.thegiftingstore@gmail.com) and open https://script.google.com/.
2. Create a new Apps Script project. Paste the contents of setup-google-form.gs into Code.gs and save.
3. Select createCreatorOnboarding, click Run and review Google's permission prompt. Authorise only in the correct store account.
4. Open the execution log. It shows the respondent URL, the form editing URL and the linked Google Sheets URL.
5. Confirm the respondent link opens for a visitor without requiring store-account access. Submit a fictitious test entry and confirm it arrives in the response sheet. Delete the test response when finished if desired.
6. Provide only the respondent URL to connect the website's creator button or embed the form. Keep the form editing URL, response sheet and real submissions private.

No real application or personal information is stored in this repository. The script is designed to avoid making duplicate forms on a successful repeat run. If the initial run fails, inspect the account's existing form and sheet before retrying. Do not share real creator data in public links.
