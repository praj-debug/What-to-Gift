/**
 * Run createCreatorOnboarding once in the Google account that owns What to Gift?.
 * Creates a Google Form and a private Google Sheets response destination.
 * No payment credentials, bank details, or identity documents are collected.
 */
function createCreatorOnboarding() {
  const props=PropertiesService.getScriptProperties();
  const existingId=props.getProperty('WTG_CREATOR_FORM_ID');
  if(existingId){
    const existing=FormApp.openById(existingId);
    Logger.log('Respondent link: '+existing.getPublishedUrl());
    Logger.log('Edit form: '+existing.getEditUrl());
    Logger.log('Responses sheet: '+SpreadsheetApp.openById(existing.getDestinationId()).getUrl());
    return;
  }
  const form=FormApp.create('What to Gift? | Become a Creator Partner', false);
  form.setDescription('We are building a community of independent makers, artists and creators. Tell us about your work. We use your details only to review your application and contact you about your potential partnership. Read our privacy policy: https://praj-debug.github.io/What-to-Gift/privacy-policy.html. Please do not share passwords, payment information or identity documents.');
  form.setConfirmationMessage('Thank you for applying! Your application has been received. We will review it and contact you if there is a suitable partnership opportunity.');
  form.setCollectEmail(false);
  form.setLimitOneResponsePerUser(false);
  form.setPublishingSummary(false);
  form.addTextItem().setTitle('Full name').setRequired(true);
  form.addTextItem().setTitle('Email address').setRequired(true).setValidation(FormApp.createTextValidation().requireTextIsEmail().build());
  form.addTextItem().setTitle('Creator or brand name').setRequired(true);
  form.addTextItem().setTitle('Instagram handle or portfolio link').setRequired(false);
  form.addTextItem().setTitle('City and state').setRequired(false);
  form.addParagraphTextItem().setTitle('What do you create? Tell us about your products, materials and customisation options.').setRequired(true);
  form.addCheckboxItem().setTitle('Application consent').setChoiceValues(['I agree to share my details for creator application review and to be contacted about my application.']).setRequired(true);
  const spreadsheet=SpreadsheetApp.create('What to Gift? - Creator Applications');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, spreadsheet.getId());
  form.setPublished(true);
  form.setAcceptingResponses(true);
  props.setProperty('WTG_CREATOR_FORM_ID',form.getId());
  Logger.log('Respondent link (share this): '+form.getPublishedUrl());
  Logger.log('Edit form (keep private): '+form.getEditUrl());
  Logger.log('Responses sheet (keep private): '+spreadsheet.getUrl());
}