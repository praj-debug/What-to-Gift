/* What to Gift? – opt-in GA4, no advertising measurement. */
(function () {
  'use strict';
  const id = 'G-WYND3QSVBQ';
  const key = 'wtg-analytics-consent-v1';
  let choice = null, loaded = false;
  try { choice = localStorage.getItem(key); } catch (_) {}
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  const denied = {analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
  gtag('consent','default',denied);
  function safeLocation() {
    const url = new URL(location.origin + location.pathname);
    const original = new URL(location.href);
    for (const param of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term']) {
      const value = original.searchParams.get(param);
      if (value && /^[a-zA-Z0-9_.-]{1,80}$/.test(value)) url.searchParams.set(param,value);
    }
    return url.href;
  }
  function safeReferrer() {
    try { const url = new URL(document.referrer); return url.origin + url.pathname; }
    catch (_) { return ''; }
  }
  function enable() {
    window['ga-disable-' + id] = false;
    gtag('consent','update',Object.assign({},denied,{analytics_storage:'granted'}));
    if (loaded) return;
    loaded = true;
    gtag('js',new Date());
    gtag('config',id,{allow_google_signals:false,allow_ad_personalization_signals:false,page_location:safeLocation(),page_referrer:safeReferrer()});
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.appendChild(tag);
  }
  function disable() {
    window['ga-disable-' + id] = true;
    if (loaded) gtag('consent','update',denied);
    for (const entry of document.cookie.split(';')) {
      const name = entry.split('=')[0].trim();
      if (!/^_ga(?:_|$)/.test(name)) continue;
      document.cookie = name + '=; Max-Age=0; Path=/';
      document.cookie = name + '=; Max-Age=0; Path=/; Domain=' + location.hostname;
      if (location.hostname.endsWith('shopwhattogift.in')) document.cookie = name + '=; Max-Age=0; Path=/; Domain=shopwhattogift.in';
    }
  }
  if (choice === 'allow') enable(); else disable();
  function event(name,params) { if(choice === 'allow' && loaded) gtag('event',name,params || {}); }
  window.WTG_ANALYTICS = event;
  function init() {
    const style = document.createElement('style');
    style.textContent = '#wtg-consent{position:fixed;z-index:10000;bottom:12px;right:12px;width:min(350px,calc(100% - 24px));box-sizing:border-box;background:#fffaf1;color:#382323;border:1px solid #e7d4c4;border-radius:9px;padding:12px 14px;box-shadow:0 4px 18px #38232324;font:12px/1.45 Inter,Arial,sans-serif}#wtg-consent[hidden]{display:none}#wtg-consent p{margin:0 0 8px;font:inherit;color:inherit}#wtg-consent a{text-decoration:underline;color:#910b16}#wtg-consent .wtg-choices{display:flex;gap:8px}#wtg-consent button,#wtg-consent-settings{font:inherit;cursor:pointer}#wtg-consent button{flex:1;min-height:36px;background:#fffaf1;color:#910b16;border:1px solid #910b16;border-radius:5px;padding:6px 10px;font-weight:600}#wtg-consent button:hover{background:#f4dfd7}#wtg-consent button:focus-visible,#wtg-consent-settings:focus-visible{outline:2px solid #910b16;outline-offset:3px}#wtg-consent-settings{border:0;background:none;color:inherit;text-decoration:underline;padding:4px 0}';
    document.head.appendChild(style);
    const panel = document.createElement('section');
    panel.id = 'wtg-consent'; panel.setAttribute('aria-label','Analytics preferences');
    panel.innerHTML = '<p>We use cookies to understand how visitors use our website and improve your browsing and shopping experience. You can choose to allow or decline analytics cookies. To learn more about our use of cookies and how to manage your preferences, click <a href="cookie-policy.html">here</a>.</p><div class="wtg-choices"><button type="button" data-choice="allow">Allow</button><button type="button" data-choice="decline">Decline</button></div>';
    panel.hidden = choice === 'allow' || choice === 'decline';
    document.body.appendChild(panel);
    const settings = document.createElement('button');
    settings.id = 'wtg-consent-settings'; settings.type = 'button'; settings.textContent = 'Analytics preferences';
    const footer = document.querySelector('footer .wrap, footer') || document.body;
    footer.appendChild(settings);
    settings.addEventListener('click',function(){panel.hidden=false;panel.querySelector('button').focus();});
    panel.addEventListener('click',function(e){
      const button = e.target.closest('button[data-choice]');
      if (!button) return;
      choice = button.dataset.choice;
      try {localStorage.setItem(key,choice);} catch (_) {}
      if (choice === 'allow') enable(); else disable();
      panel.hidden=true; settings.focus({preventScroll:true});
    });
    document.querySelectorAll('.preview-card details').forEach(function(details){
      details.addEventListener('toggle',function(){
        if (!details.open) return;
        const heading = details.closest('.preview-card').querySelector('h3');
        if (heading) event('product_preview',{product_name:heading.textContent.trim()});
      });
    });
    document.querySelectorAll('a[href="https://forms.gle/pez79Auv3ARCAV3Z9"]').forEach(function(link){
      link.addEventListener('click',function(){event('creator_application_click');});
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
