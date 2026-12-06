/* Customer-facing digital stamp card (installable PWA) with mobile + PIN login. */
(function () {
  'use strict';
  const { h, put, api, toast, stampGrid, confetti, fmtDate, confirmBox, modal } = window.MR;

  const T = {
    en: {
      lang: 'हिंदी', locale: 'en-IN',
      kicker: 'Momo loyalty card',
      offer: (n) => ['Buy ', h('em', null, `${n} plates`), ', get 1 FREE'],
      step1: 'Join free', step1b: 'in 10 seconds', step2: 'Show your card', step2b: 'at the counter', step3: 'Every plate', step3b: 'gets a stamp',
      joinTitle: 'Get your free card', joinSub: 'No app download. Log in from any phone with your number + PIN.',
      name: 'Your name', namePh: 'e.g. Rahul', phone: 'Mobile number', phonePh: '10-digit number',
      pin: 'Create a 4-digit PIN', pinLogin: '4-digit PIN', pin2: 'Type the PIN again', pinHelp: 'You’ll use this PIN to log in again. Don’t share it.',
      pinMismatch: 'The two PINs don’t match', pinShort: 'PIN must be 4 digits',
      remember: 'Keep me logged in on this phone', rememberHelp: 'Only tick this on your own phone. Otherwise you’re logged out when you close this page.',
      consent: (shop) => `I agree that ${shop} stores my name and number to run this loyalty card. I can ask the shop to delete it any time.`,
      join: 'Get my momo card', joining: 'Creating your card…',
      haveCard: 'Already a member?', loginBtn: 'Log in', newHere: 'New here? Get a free card',
      loginTitle: 'Log in to your card', loginSub: 'Use the mobile number and PIN you chose when you joined.',
      loggingIn: 'Logging in…', forgot: 'Forgot your PIN? Tell the counter your mobile number — they’ll give you a one-time PIN.',
      noPin: 'Your card has no PIN yet. Ask at the counter for a one-time PIN (takes 5 seconds).',
      signupClosed: 'Ask at the counter to join — it takes 10 seconds.',
      exists: 'This number already has a card. Please log in.',
      loggedOut: 'You were logged out. Log in with your mobile number and PIN.',
      claimTitle: 'Secure your card', claimSub: 'Choose a 4-digit PIN. Next time you can log in from any phone with your number + PIN.',
      claimBtn: 'Save PIN & open card',
      setTitle: 'Choose your own PIN', setSub: 'You logged in with a one-time PIN. Pick a new PIN only you know.', setBtn: 'Save my PIN', later: 'Later',
      pinSaved: 'PIN saved ✓',
      hi: 'Hello', member: 'Member since',
      left: (n) => (n === 1 ? 'Just 1 more plate for a FREE plate!' : `${n} more plates for a FREE plate`),
      leftSub: (n, reward) => `Every plate you buy = 1 stamp. ${n} stamps = ${reward}.`,
      firstSub: 'Show this card when you order. Every plate = 1 stamp.',
      rewardReady: (r) => (r > 1 ? `${r} FREE plates ready!` : 'Your FREE plate is ready!'),
      rewardShow: 'Show this screen at the counter',
      live: 'Live card',
      showQr: 'Show this at the counter', yourCode: 'Your card code', qrNote: 'This QR changes every few minutes — screenshots won’t work.',
      plates: 'Plates bought', free: 'Free enjoyed', visits: 'Stamps now',
      history: 'Recent activity', none: 'No activity yet — your first stamp is waiting!',
      hStamp: (p) => `+${p} plate${p > 1 ? 's' : ''} stamped`, hEarn: (e) => ` · 🎁 ${e} free earned`,
      hRedeem: (r) => `🎉 ${r} free plate${r > 1 ? 's' : ''} enjoyed`, hAdjust: 'Card corrected by shop', hWelcome: 'Welcome bonus stamp',
      install: 'Add card to home screen', iosInstall: 'On iPhone: tap Share ↗ then “Add to Home Screen”.',
      account: 'Account', stayIn: 'You stay logged in on this phone.', shortIn: (hrs) => `You’ll be logged out when you close this page (or after ${hrs} h).`,
      phonesIn: (n) => (n > 1 ? `Logged in on ${n} phones` : 'Logged in on this phone only'),
      logout: 'Log out', logoutAll: 'Log out of all phones', changePin: 'Change PIN',
      logoutAllQ: 'Log out of every phone?', logoutAllT: 'Your stamps stay safe. You’ll need your number and PIN to log in again.',
      cancel: 'Cancel', save: 'Save', curPin: 'Current PIN', newPin: 'New PIN',
      offline: 'Offline — showing last saved card',
      newStamp: (p) => `+${p} stamp${p > 1 ? 's' : ''} added! 🥟`, gotFree: 'You earned a FREE plate! 🎉',
      blocked: 'This card is paused. Please talk to the shop.',
      freeLbl: 'FREE',
    },
    hi: {
      lang: 'English', locale: 'hi-IN',
      kicker: 'मोमो लॉयल्टी कार्ड',
      offer: (n) => [h('em', null, `${n} प्लेट`), ' खरीदें, 1 प्लेट मुफ़्त'],
      step1: 'मुफ़्त जुड़ें', step1b: '10 सेकंड में', step2: 'कार्ड दिखाएँ', step2b: 'काउंटर पर', step3: 'हर प्लेट', step3b: 'पर 1 स्टैम्प',
      joinTitle: 'अपना मुफ़्त कार्ड पाएँ', joinSub: 'कोई ऐप डाउनलोड नहीं। किसी भी फ़ोन से नंबर + PIN डालकर लॉग इन करें।',
      name: 'आपका नाम', namePh: 'जैसे राहुल', phone: 'मोबाइल नंबर', phonePh: '10 अंकों का नंबर',
      pin: '4 अंकों का PIN बनाएँ', pinLogin: '4 अंकों का PIN', pin2: 'PIN दोबारा लिखें', pinHelp: 'दोबारा लॉग इन करने के लिए यही PIN लगेगा। किसी को न बताएँ।',
      pinMismatch: 'दोनों PIN एक जैसे नहीं हैं', pinShort: 'PIN 4 अंकों का होना चाहिए',
      remember: 'इस फ़ोन पर लॉग इन रहने दें', rememberHelp: 'सिर्फ़ अपने फ़ोन पर टिक करें। वरना पेज बंद करते ही लॉग आउट हो जाएगा।',
      consent: (shop) => `मैं सहमत हूँ कि ${shop} यह लॉयल्टी कार्ड चलाने के लिए मेरा नाम और नंबर रखे। मैं कभी भी इसे हटाने को कह सकता/सकती हूँ।`,
      join: 'मेरा मोमो कार्ड बनाएँ', joining: 'कार्ड बन रहा है…',
      haveCard: 'पहले से सदस्य हैं?', loginBtn: 'लॉग इन', newHere: 'नए हैं? मुफ़्त कार्ड बनाएँ',
      loginTitle: 'अपने कार्ड में लॉग इन करें', loginSub: 'जुड़ते समय चुना मोबाइल नंबर और PIN डालें।',
      loggingIn: 'लॉग इन हो रहा है…', forgot: 'PIN भूल गए? काउंटर पर अपना मोबाइल नंबर बताएँ — वे एक बार वाला PIN देंगे।',
      noPin: 'आपके कार्ड का अभी कोई PIN नहीं है। काउंटर से एक बार वाला PIN लें (5 सेकंड)।',
      signupClosed: 'जुड़ने के लिए काउंटर पर पूछें — बस 10 सेकंड लगेंगे।',
      exists: 'इस नंबर का कार्ड पहले से है। कृपया लॉग इन करें।',
      loggedOut: 'आप लॉग आउट हो गए हैं। मोबाइल नंबर और PIN से लॉग इन करें।',
      claimTitle: 'अपना कार्ड सुरक्षित करें', claimSub: '4 अंकों का PIN चुनें। फिर किसी भी फ़ोन से नंबर + PIN डालकर लॉग इन कर सकेंगे।',
      claimBtn: 'PIN सेव करें और कार्ड खोलें',
      setTitle: 'अपना PIN चुनें', setSub: 'आपने एक बार वाले PIN से लॉग इन किया है। अब नया PIN चुनें जो सिर्फ़ आपको पता हो।', setBtn: 'मेरा PIN सेव करें', later: 'बाद में',
      pinSaved: 'PIN सेव हो गया ✓',
      hi: 'नमस्ते', member: 'सदस्य बने',
      left: (n) => (n === 1 ? 'बस 1 प्लेट और — फिर 1 प्लेट मुफ़्त!' : `मुफ़्त प्लेट के लिए ${n} प्लेट और`),
      leftSub: (n, reward) => `हर प्लेट = 1 स्टैम्प। ${n} स्टैम्प = ${reward}।`,
      firstSub: 'ऑर्डर करते समय यह कार्ड दिखाएँ। हर प्लेट = 1 स्टैम्प।',
      rewardReady: (r) => (r > 1 ? `${r} मुफ़्त प्लेट तैयार!` : 'आपकी मुफ़्त प्लेट तैयार है!'),
      rewardShow: 'यह स्क्रीन काउंटर पर दिखाएँ',
      live: 'लाइव कार्ड',
      showQr: 'यह काउंटर पर दिखाएँ', yourCode: 'आपका कार्ड कोड', qrNote: 'यह QR हर कुछ मिनट में बदलता है — स्क्रीनशॉट काम नहीं करेगा।',
      plates: 'खरीदी प्लेट', free: 'मुफ़्त ली', visits: 'अभी स्टैम्प',
      history: 'हाल की गतिविधि', none: 'अभी कोई गतिविधि नहीं — पहला स्टैम्प आपका इंतज़ार कर रहा है!',
      hStamp: (p) => `+${p} प्लेट का स्टैम्प`, hEarn: (e) => ` · 🎁 ${e} मुफ़्त मिली`,
      hRedeem: (r) => `🎉 ${r} मुफ़्त प्लेट ली`, hAdjust: 'दुकान ने कार्ड ठीक किया', hWelcome: 'वेलकम बोनस स्टैम्प',
      install: 'कार्ड होम स्क्रीन पर जोड़ें', iosInstall: 'iPhone पर: Share ↗ दबाएँ, फिर “Add to Home Screen”।',
      account: 'खाता', stayIn: 'आप इस फ़ोन पर लॉग इन रहेंगे।', shortIn: (hrs) => `पेज बंद करते ही (या ${hrs} घंटे बाद) आप लॉग आउट हो जाएँगे।`,
      phonesIn: (n) => (n > 1 ? `${n} फ़ोन पर लॉग इन` : 'सिर्फ़ इसी फ़ोन पर लॉग इन'),
      logout: 'लॉग आउट', logoutAll: 'सभी फ़ोन से लॉग आउट', changePin: 'PIN बदलें',
      logoutAllQ: 'सभी फ़ोन से लॉग आउट करें?', logoutAllT: 'आपके स्टैम्प सुरक्षित रहेंगे। दोबारा लॉग इन के लिए नंबर और PIN लगेगा।',
      cancel: 'रद्द करें', save: 'सेव करें', curPin: 'मौजूदा PIN', newPin: 'नया PIN',
      offline: 'ऑफ़लाइन — आख़िरी सेव किया कार्ड दिख रहा है',
      newStamp: (p) => `+${p} स्टैम्प जुड़ गए! 🥟`, gotFree: 'आपको मुफ़्त प्लेट मिल गई! 🎉',
      blocked: 'यह कार्ड रुका हुआ है। कृपया दुकान से बात करें।',
      freeLbl: 'मुफ़्त',
    },
  };

  /* ---------- storage: the login token lives in sessionStorage (gone when the tab closes)
     unless "keep me logged in" was ticked, then in localStorage ---------- */
  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* private mode */ } },
    del(k) { try { localStorage.removeItem(k); } catch (_) { /* ignore */ } },
  };
  const Sess = {
    get() {
      let s = null;
      try { s = sessionStorage.getItem('md_s'); } catch (_) { /* ignore */ }
      return s || LS.get('md_s');
    },
    remembered() { return !!LS.get('md_s'); },
    set(token, remember) {
      Sess.clear();
      try { if (remember) localStorage.setItem('md_s', token); else sessionStorage.setItem('md_s', token); } catch (_) { /* ignore */ }
    },
    clear() {
      try { sessionStorage.removeItem('md_s'); } catch (_) { /* ignore */ }
      LS.del('md_s'); LS.del('md_card_cache');
      LS.del('mr_card'); LS.del('mr_card_cache'); // pre-PIN versions
    },
  };
  const authH = () => ({ authorization: 'Bearer ' + (Sess.get() || '') });

  let lang = LS.get('mr_lang') || ((navigator.language || '').startsWith('hi') ? 'hi' : 'en');
  let t = T[lang];
  let config = null;
  let current = null;
  let pollTimer = null;
  let deferredInstall = null;
  let lastView = () => route();
  const app = document.getElementById('app');

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; if (current) renderCard(current); });

  document.getElementById('langBtn').addEventListener('click', () => {
    lang = lang === 'en' ? 'hi' : 'en';
    LS.set('mr_lang', lang);
    t = T[lang];
    setHeader();
    if (current) renderCard(current); else lastView();
  });

  function setHeader() {
    document.documentElement.lang = lang;
    document.getElementById('langBtn').textContent = t.lang;
    if (!config) return;
    document.getElementById('shopName').textContent = config.shop_name;
    document.getElementById('tagline').textContent = config.tagline || '';
    document.title = `${config.shop_name} · Momo Card`;
    document.getElementById('foot').textContent = [config.shop_address, config.shop_phone].filter(Boolean).join(' · ');
  }

  const legacyFromPath = () => {
    const m = location.pathname.match(/^\/c\/([A-Za-z0-9_-]{16,64})$/);
    return m ? m[1] : null;
  };
  const go = (path) => { if (location.pathname !== path) history.pushState(null, '', path); };

  async function route() {
    if (!config) {
      try { config = await api('GET', '/api/public/config'); LS.set('mr_config', JSON.stringify(config)); }
      catch (_) { config = JSON.parse(LS.get('mr_config') || 'null'); }
    }
    setHeader();
    const legacy = legacyFromPath() || LS.get('mr_card');
    if (Sess.get()) { if (location.pathname !== '/') history.replaceState(null, '', '/'); return loadCard(true); }
    stopPolling();
    if (legacy) return renderClaim(legacy);
    if (location.pathname === '/login') return renderLogin();
    return renderJoin();
  }

  /* ---------- small form helpers ---------- */
  // A masked text box, not type=password, so browsers never fill a saved staff password into it.
  const pinInput = () => h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4, autocomplete: 'off', 'data-lpignore': 'true', 'data-1p-ignore': 'true', placeholder: '••••', class: 'pin-in' });
  const field = (label, input, help) => h('label', { class: 'field' }, h('span', null, label), input, help ? h('div', { class: 'tiny muted', style: 'margin-top:.25rem' }, help) : null);
  const phoneField = (input) => field(t.phone, h('div', { class: 'input-prefix' }, h('b', null, '+91'), input));
  const digitsOnly = (el) => el.addEventListener('input', () => { el.value = el.value.replace(/\D/g, '').slice(0, 4); });
  const rememberBox = (checked) => {
    const cb = h('input', { type: 'checkbox', checked });
    return { cb, el: h('label', { class: 'check' }, cb, h('span', null, h('b', null, t.remember), h('br'), h('span', { class: 'tiny' }, t.rememberHelp))) };
  };
  function hero(n) {
    return h('section', { class: 'card hero' },
      h('img', { class: 'hero-logo', src: '/assets/logo-512.png', width: 150, height: 150, alt: config ? config.shop_name : '' }),
      h('div', { class: 'kicker' }, t.kicker),
      h('h1', null, t.offer(n)),
      config && config.reward_name ? h('div', { class: 'muted small' }, config.reward_name) : null,
      stampGrid({ stamps: Math.min(n, 3), required: n, rewards: 0, popFrom: 0, freeLabel: t.freeLbl }),
      h('div', { class: 'steps' },
        h('div', null, h('b', null, '1'), t.step1, h('br'), h('span', { class: 'tiny' }, t.step1b)),
        h('div', null, h('b', null, '2'), t.step2, h('br'), h('span', { class: 'tiny' }, t.step2b)),
        h('div', null, h('b', null, '3'), t.step3, h('br'), h('span', { class: 'tiny' }, t.step3b))));
  }
  function afterLogin(r, extra) {
    Sess.set(r.token, r.remember);
    go('/');
    if (r.must_set_pin) return renderSetPin(extra && extra.current);
    return loadCard(true);
  }

  /* ---------- join ---------- */
  function renderJoin(msg) {
    lastView = () => renderJoin(msg);
    go('/');
    const n = config ? config.stamps_required : 5;
    const nameIn = h('input', { type: 'text', autocomplete: 'given-name', placeholder: t.namePh, maxlength: 60 });
    const phoneIn = h('input', { type: 'tel', inputmode: 'numeric', autocomplete: 'tel-national', placeholder: t.phonePh, maxlength: 14 });
    const p1 = pinInput(); const p2 = pinInput(); digitsOnly(p1); digitsOnly(p2);
    const rem = rememberBox(true);
    const consent = h('input', { type: 'checkbox' });
    const err = h('div', { class: 'alert bad', hidden: true });
    const btn = h('button', { class: 'btn primary lg block', type: 'submit' }, t.join);
    const signupOpen = !config || config.allow_self_signup;
    const fail = (m) => { err.textContent = m; err.hidden = false; };

    const form = h('form', { class: 'stack', novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); err.hidden = true;
      if (p1.value.length !== 4) return fail(t.pinShort);
      if (p1.value !== p2.value) return fail(t.pinMismatch);
      if (!consent.checked) return fail(t.consent(config ? config.shop_name : ''));
      btn.disabled = true; btn.textContent = t.joining;
      try {
        const r = await api('POST', '/api/public/join', { name: nameIn.value, phone: phoneIn.value, pin: p1.value, consent: true, remember: rem.cb.checked });
        confetti(50);
        afterLogin(r);
      } catch (ex) {
        if (ex.code === 'PHONE_EXISTS') return renderLogin(t.exists, phoneIn.value);
        fail(ex.message);
        btn.disabled = false; btn.textContent = t.join;
      }
    } },
    h('h2', { class: 'sect-title' }, t.joinTitle),
    h('p', { class: 'muted small' }, t.joinSub),
    field(t.name, nameIn), phoneField(phoneIn),
    h('div', { class: 'pin-row' }, field(t.pin, p1), field(t.pin2, p2)),
    h('div', { class: 'tiny muted' }, t.pinHelp),
    rem.el,
    h('label', { class: 'check' }, consent, h('span', null, t.consent(config ? config.shop_name : 'the shop'))),
    err, btn);

    put(app,
      hero(n),
      msg ? h('div', { class: 'alert warn', style: 'margin-top:1rem' }, msg) : null,
      h('section', { class: 'card', style: 'margin-top:1rem' },
        signupOpen ? form : h('div', { class: 'alert warn' }, t.signupClosed),
        h('div', { class: 'or' }, t.haveCard),
        h('button', { class: 'btn block lg', onclick: () => renderLogin() }, t.loginBtn)));
  }

  /* ---------- login ---------- */
  function renderLogin(msg, phone) {
    lastView = () => renderLogin(msg, phone);
    go('/login');
    const phoneIn = h('input', { type: 'tel', inputmode: 'numeric', autocomplete: 'tel-national', name: 'customer-mobile', placeholder: t.phonePh, maxlength: 14, value: phone || '' });
    const pin = pinInput(); digitsOnly(pin);
    const rem = rememberBox(false);
    const err = h('div', { class: 'alert bad', hidden: true });
    const btn = h('button', { class: 'btn primary lg block', type: 'submit' }, t.loginBtn);
    put(app,
      h('section', { class: 'card center', style: 'padding-top:1.4rem' },
        h('img', { class: 'hero-logo', src: '/assets/logo-512.png', width: 120, height: 120, alt: '', style: 'width:120px;height:120px' }),
        h('h2', null, t.loginTitle), h('p', { class: 'muted small' }, t.loginSub)),
      msg ? h('div', { class: 'alert warn', style: 'margin-top:1rem' }, msg) : null,
      h('section', { class: 'card', style: 'margin-top:1rem' },
        h('form', { class: 'stack', novalidate: true, onsubmit: async (e) => {
          e.preventDefault(); err.hidden = true;
          if (pin.value.length !== 4) { err.textContent = t.pinShort; err.hidden = false; return; }
          btn.disabled = true; btn.textContent = t.loggingIn;
          try {
            const typed = pin.value;
            const r = await api('POST', '/api/public/login', { phone: phoneIn.value, pin: typed, remember: rem.cb.checked });
            afterLogin(r, { current: typed });
          } catch (ex) {
            err.textContent = ex.code === 'NO_PIN' ? t.noPin : ex.message; err.hidden = false;
            btn.disabled = false; btn.textContent = t.loginBtn; pin.value = ''; pin.focus();
          }
        } }, phoneField(phoneIn), field(t.pinLogin, pin), rem.el, err, btn),
        h('p', { class: 'tiny muted', style: 'margin-top:1rem' }, '🔑 ' + t.forgot),
        h('div', { class: 'or' }, ''),
        h('button', { class: 'btn block', onclick: () => renderJoin() }, t.newHere)));
    (phone ? pin : phoneIn).focus();
  }

  /* ---------- old card link (from before PINs) → choose a PIN once ---------- */
  function renderClaim(token) {
    lastView = () => renderClaim(token);
    const p1 = pinInput(); const p2 = pinInput(); digitsOnly(p1); digitsOnly(p2);
    const rem = rememberBox(true);
    const err = h('div', { class: 'alert bad', hidden: true });
    const btn = h('button', { class: 'btn primary lg block', type: 'submit' }, t.claimBtn);
    const forget = () => { LS.del('mr_card'); LS.del('mr_card_cache'); };
    put(app, h('section', { class: 'card' },
      h('h2', null, '🔒 ' + t.claimTitle), h('p', { class: 'muted small' }, t.claimSub),
      h('form', { class: 'stack', novalidate: true, onsubmit: async (e) => {
        e.preventDefault(); err.hidden = true;
        if (p1.value.length !== 4) { err.textContent = t.pinShort; err.hidden = false; return; }
        if (p1.value !== p2.value) { err.textContent = t.pinMismatch; err.hidden = false; return; }
        btn.disabled = true;
        try {
          const r = await api('POST', '/api/public/claim', { card_token: token, pin: p1.value, remember: rem.cb.checked });
          forget();
          toast(t.pinSaved, 'good');
          afterLogin(r);
        } catch (ex) {
          if (ex.code === 'PIN_ALREADY_SET') { forget(); return renderLogin(t.loggedOut); }
          if (ex.code === 'NOT_FOUND') { forget(); return renderJoin(); }
          err.textContent = ex.message; err.hidden = false; btn.disabled = false;
        }
      } }, h('div', { class: 'pin-row' }, field(t.pin, p1), field(t.pin2, p2)), rem.el, err, btn),
      h('div', { class: 'or' }, t.haveCard),
      h('button', { class: 'btn block', onclick: () => { forget(); renderLogin(); } }, t.loginBtn)));
  }

  /* ---------- after a one-time PIN: pick their own ---------- */
  function renderSetPin(currentPin) {
    lastView = () => renderSetPin(currentPin);
    const p1 = pinInput(); const p2 = pinInput(); digitsOnly(p1); digitsOnly(p2);
    const err = h('div', { class: 'alert bad', hidden: true });
    put(app, h('section', { class: 'card' },
      h('h2', null, '🔑 ' + t.setTitle), h('p', { class: 'muted small' }, t.setSub),
      h('form', { class: 'stack', novalidate: true, onsubmit: async (e) => {
        e.preventDefault(); err.hidden = true;
        if (p1.value.length !== 4) { err.textContent = t.pinShort; err.hidden = false; return; }
        if (p1.value !== p2.value) { err.textContent = t.pinMismatch; err.hidden = false; return; }
        try {
          await api('POST', '/api/public/me/pin', { current: currentPin, pin: p1.value }, authH());
          toast(t.pinSaved, 'good');
          loadCard(true);
        } catch (ex) { err.textContent = ex.message; err.hidden = false; }
      } }, h('div', { class: 'pin-row' }, field(t.newPin, p1), field(t.pin2, p2)), err,
      h('button', { class: 'btn primary lg block', type: 'submit' }, t.setBtn)),
      h('button', { class: 'btn ghost block', style: 'margin-top:.5rem', onclick: () => loadCard(true) }, t.later)));
  }

  /* ---------- card ---------- */
  async function loadCard(first) {
    try {
      const data = await api('GET', '/api/public/me', undefined, authH());
      if (data.session && data.session.remember) LS.set('md_card_cache', JSON.stringify(data));
      const prev = current;
      current = data;
      config = data.shop;
      setHeader();
      if (prev && !first && JSON.stringify(prev.customer) === JSON.stringify(data.customer)
        && prev.scan.code === data.scan.code && prev.session.phones === data.session.phones) return startPolling();
      let popFrom = null;
      if (prev && !first) {
        const p = prev.customer, n = data.customer;
        const gained = n.total_plates - p.total_plates;
        if (gained > 0) {
          popFrom = n.rewards_available > p.rewards_available ? 0 : p.stamps;
          toast(t.newStamp(gained), 'good');
          if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
        }
        if (n.rewards_available > p.rewards_available) { confetti(); toast(t.gotFree, 'good', 5000); }
      }
      renderCard(data, { popFrom });
      startPolling();
    } catch (e) {
      if (e.status === 401) {
        Sess.clear(); current = null; stopPolling();
        return renderLogin(t.loggedOut);
      }
      const cached = Sess.remembered() ? JSON.parse(LS.get('md_card_cache') || 'null') : null;
      if (cached && (!current || first)) { current = cached; renderCard(cached, { offline: true }); }
      startPolling();
    }
  }

  function historyLine(x) {
    if (x.type === 'stamp') return t.hStamp(x.plates) + (x.rewards_earned ? t.hEarn(x.rewards_earned) : '');
    if (x.type === 'redeem') return t.hRedeem(x.rewards_redeemed);
    if (x.type === 'welcome') return t.hWelcome;
    return t.hAdjust;
  }

  async function logout(all) {
    if (all && !(await confirmBox(t.logoutAllQ, t.logoutAllT, { ok: t.logoutAll, cancel: t.cancel, danger: true }))) return;
    try { await api('POST', all ? '/api/public/me/logout-all' : '/api/public/me/logout', {}, authH()); } catch (_) { /* logged out locally anyway */ }
    Sess.clear(); current = null; stopPolling();
    renderLogin();
  }

  async function changePin() {
    const cur = pinInput(); const p1 = pinInput(); const p2 = pinInput();
    [cur, p1, p2].forEach(digitsOnly);
    const err = h('div', { class: 'alert bad', hidden: true });
    await modal((close) => [
      h('h3', null, t.changePin),
      h('form', { class: 'stack', onsubmit: async (e) => {
        e.preventDefault(); err.hidden = true;
        if (p1.value.length !== 4) { err.textContent = t.pinShort; err.hidden = false; return; }
        if (p1.value !== p2.value) { err.textContent = t.pinMismatch; err.hidden = false; return; }
        try { await api('POST', '/api/public/me/pin', { current: cur.value, pin: p1.value }, authH()); toast(t.pinSaved, 'good'); close(true); }
        catch (ex) { err.textContent = ex.message; err.hidden = false; }
      } }, field(t.curPin, cur), h('div', { class: 'pin-row' }, field(t.newPin, p1), field(t.pin2, p2)), err,
      h('div', { class: 'row', style: 'justify-content:flex-end' },
        h('button', { class: 'btn', type: 'button', onclick: () => close() }, t.cancel),
        h('button', { class: 'btn primary', type: 'submit' }, t.save))),
    ]);
  }

  function renderCard(data, { popFrom = null, offline = false } = {}) {
    lastView = () => renderCard(data);
    const c = data.customer;
    const req = data.shop.stamps_required;
    const left = req - c.stamps;
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone;
    const sess = data.session || {};
    const hrs = Math.max(1, Math.round(((sess.expires_at || Date.now()) - Date.now()) / 3600000));

    put(app,
      offline ? h('span', { class: 'badge warn offline-pill' }, t.offline) : null,
      c.blocked ? h('div', { class: 'alert bad', style: 'margin-bottom:1rem' }, t.blocked) : null,
      h('section', { class: 'card mcard' },
        h('div', { class: 'head' },
          h('div', { class: 'row between', style: 'align-items:flex-start' },
            h('div', null, h('div', { class: 'hi' }, t.hi + ','), h('div', { class: 'nm' }, c.name)),
            h('button', { class: 'btn sm head-btn', onclick: () => logout(false) }, t.logout)),
          h('div', { class: 'tiny', style: 'opacity:.85;margin-top:.2rem' }, `● ${t.live} · ${t.member} ${fmtDate(c.member_since, t.locale)} · +91 ${c.phone_masked}`)),
        h('div', { class: 'body' },
          stampGrid({ stamps: c.stamps, required: req, rewards: c.rewards_available, popFrom, freeLabel: t.freeLbl }),
          h('div', { class: 'progress-msg' }, t.left(left)),
          h('div', { class: 'progress-sub' }, c.total_plates === 0 && !c.rewards_available ? t.firstSub : t.leftSub(req, data.shop.reward_name)),
          h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': req, 'aria-valuenow': c.stamps },
            (() => { const i = h('i'); i.style.width = (c.stamps / req) * 100 + '%'; return i; })()),
          c.rewards_available > 0 ? h('div', { class: 'reward' },
            h('div', { class: 'big' }, '🎁 ' + t.rewardReady(c.rewards_available)),
            h('div', null, data.shop.reward_name),
            h('div', { class: 'small', style: 'margin-top:.3rem;font-weight:700' }, t.rewardShow),
            h('div', { class: 'live' }, h('i'), h('span', { class: 'clock' }, clockText()))) : null)),

      h('section', { class: 'card qr', style: 'margin-top:1rem' },
        h('div', { class: 'small muted', style: 'font-weight:700' }, t.showQr),
        offline ? h('div', { class: 'alert warn small' }, t.offline)
          : h('img', { src: '/qr.svg?d=' + encodeURIComponent(data.scan.code), alt: 'Card QR code', width: 200, height: 200 }),
        h('div', { class: 'tiny muted center', style: 'max-width:260px' }, t.qrNote),
        h('div', { class: 'tiny muted', style: 'margin-top:.4rem' }, t.yourCode),
        h('div', { class: 'code' }, c.code)),

      h('section', { class: 'stats3', style: 'margin-top:1rem' },
        h('div', null, h('b', { class: 'num' }, c.total_plates), h('span', null, t.plates)),
        h('div', null, h('b', { class: 'num' }, c.total_rewards_redeemed), h('span', null, t.free)),
        h('div', null, h('b', { class: 'num' }, `${c.stamps}/${req}`), h('span', null, t.visits))),

      h('section', { class: 'card', style: 'margin-top:1rem' },
        h('h3', { class: 'small' }, t.history),
        data.history.length
          ? h('ul', { class: 'hist' }, data.history.map((x) => h('li', null, h('span', null, historyLine(x)), h('span', { class: 'when' }, fmtDate(x.created_at, t.locale)))))
          : h('p', { class: 'muted small' }, t.none)),

      h('section', { class: 'card', style: 'margin-top:1rem' },
        h('h3', { class: 'small' }, t.account),
        h('p', { class: 'small muted' }, (sess.remember ? t.stayIn : t.shortIn(hrs)) + ' ' + t.phonesIn(sess.phones || 1) + '.'),
        h('div', { class: 'actions' },
          deferredInstall ? h('button', { class: 'btn block', onclick: async () => { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; renderCard(current); } }, '📲 ' + t.install) : null,
          !deferredInstall && isIOS ? h('p', { class: 'tiny muted center' }, t.iosInstall) : null,
          h('div', { class: 'row' },
            h('button', { class: 'btn grow', onclick: changePin }, '🔑 ' + t.changePin),
            h('button', { class: 'btn grow', onclick: () => logout(false) }, t.logout)),
          (sess.phones || 1) > 1 ? h('button', { class: 'btn ghost sm', onclick: () => logout(true) }, `${t.logoutAll} (${sess.phones})`) : null)));
  }

  // A ticking clock on the reward banner makes a screenshot easy to spot.
  function clockText() { return new Date().toLocaleTimeString(t.locale, { hour: 'numeric', minute: '2-digit', second: '2-digit' }); }
  setInterval(() => { document.querySelectorAll('.clock').forEach((el) => { el.textContent = clockText(); }); }, 1000);

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(() => { if (document.visibilityState === 'visible' && Sess.get()) loadCard(false); }, 8000);
  }
  function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && current && Sess.get()) loadCard(false);
  });
  window.addEventListener('popstate', () => { current = null; route(); });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  route();
})();
