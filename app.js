(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const siteTextFillSelector = 'main h1, main h2, main h3, main h4, main p, main li, main blockquote, main figcaption, main label, main .eyebrow, main .section-index, .stats-grid > div > span, .site-footer p, .site-footer a';
  const siteTextFillTargets = new Set();
  const siteTextFillStarted = new WeakSet();
  const siteTextFillMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let siteTextFillObserver = null;
  let siteTextFillReady = false;
  let siteTextFillFallbackQueued = false;
  const announcementTrack = $('.announcement-track');
  const announcementCopy = $('.announcement-copy');
  if (announcementTrack && announcementCopy) {
    const repeatedAnnouncement = announcementCopy.cloneNode(true);
    repeatedAnnouncement.setAttribute('aria-hidden', 'true');
    announcementTrack.append(repeatedAnnouncement);
  }
  const toast = $('.toast');
  let toastTimer;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 4000);
  }

  // The menu is intentionally a compact mobile navigation, and closes after each choice.
  const menu = $('#mobile-menu');
  const menuToggle = $('.menu-toggle');
  function setMenu(open) {
    menu.hidden = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.classList.toggle('menu-open', open);
    if (!open) requestAnimationFrame(attemptAutomaticRegistrationIfReady);
  }
  menuToggle.addEventListener('click', () => setMenu(menu.hidden));
  $$('a', menu).forEach(link => link.addEventListener('click', () => setMenu(false)));
  $('.language-button').addEventListener('click', () => showToast('Armenian language copy was not included in the supplied package.'));

  const treatmentCards = $$('.treatment-card');
  const fineHoverPointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  function setTreatmentCardOpen(card, open) {
    if (card.classList.contains('is-revealed') === open) return;
    card.classList.toggle('is-revealed', open);
    const toggle = $('[data-treatment-toggle]', card);
    const details = $('.treatment-details', card);
    toggle.setAttribute('aria-expanded', String(open));
    details.setAttribute('aria-hidden', String(!open));
    details.inert = !open;
    if (open) revealSiteTextFill(details);
  }
  treatmentCards.forEach(card => {
    const details = $('.treatment-details', card);
    let wasOpenOnPointerDown = false;
    details.inert = true;
    card.addEventListener('pointerdown', () => { wasOpenOnPointerDown = card.classList.contains('is-revealed'); }, true);
    card.addEventListener('pointerenter', event => {
      if (fineHoverPointer.matches && event.pointerType !== 'touch') setTreatmentCardOpen(card, true);
    });
    card.addEventListener('pointerleave', () => {
      if (fineHoverPointer.matches && !card.contains(document.activeElement)) setTreatmentCardOpen(card, false);
    });
    card.addEventListener('focusin', () => setTreatmentCardOpen(card, true));
    card.addEventListener('focusout', () => {
      requestAnimationFrame(() => {
        if (!card.contains(document.activeElement) && (!fineHoverPointer.matches || !card.matches(':hover'))) setTreatmentCardOpen(card, false);
      });
    });
    card.addEventListener('click', event => {
      if (event.target.closest('[data-book]')) { wasOpenOnPointerDown = false; return; }
      if (fineHoverPointer.matches) { wasOpenOnPointerDown = false; return; }
      const openedFromButtonFocus = event.target.closest('[data-treatment-toggle]') && event.detail > 0 && !wasOpenOnPointerDown && card.classList.contains('is-revealed');
      wasOpenOnPointerDown = false;
      if (openedFromButtonFocus) return;
      const willOpen = !card.classList.contains('is-revealed');
      treatmentCards.forEach(other => { if (other !== card) setTreatmentCardOpen(other, false); });
      setTreatmentCardOpen(card, willOpen);
    });
  });

  const floatingChatToggle = $('.floating-chat');
  const floatingActions = $('#floating-actions');
  const chatBackdrop = $('#chat-backdrop');
  const chatDialog = $('#quick-chat');
  const chatConversation = $('[data-chat-conversation]', chatDialog);
  const chatMessages = $('[data-chat-messages]', chatDialog);
  const chatOptions = $('[data-chat-options]', chatDialog);
  const chatRegistration = $('[data-chat-registration]', chatDialog);
  const chatReset = $('[data-chat-reset]', chatDialog);
  const chatForm = $('[data-chat-form]', chatDialog);
  const chatInput = $('[data-chat-input]', chatForm);
  const CHAT_FLOW = {
    prompt: 'Choose a topic to continue.',
    topics: {
      appointment: {
        label: 'Appointments',
        response: 'The existing registration form is available to continue an appointment request.',
        next: 'registration'
      },
      information: {
        label: 'Clinic information',
        response: 'Approved clinic information can be added to this chat when it is provided.'
      },
      other: {
        label: 'Something else',
        response: 'This temporary preview does not accept free-form questions yet.'
      }
    }
  };

  function addChatMessage(text, selection = false) {
    const message = document.createElement('p');
    message.className = `chat-message${selection ? ' is-selection' : ''}`;
    message.textContent = text;
    chatMessages.append(message);
    requestAnimationFrame(() => { chatConversation.scrollTop = chatConversation.scrollHeight; });
  }

  function resetChatFlow() {
    chatMessages.replaceChildren();
    addChatMessage(CHAT_FLOW.prompt);
    chatOptions.hidden = false;
    chatRegistration.hidden = true;
    chatReset.hidden = true;
    chatInput.value = '';
  }

  function setChatBackgroundInert(inert) {
    [$('.announcement'), $('.site-header'), $('main'), $('.site-footer'), floatingActions, floatingChatToggle, $('.toast')]
      .filter(Boolean)
      .forEach(node => { node.inert = inert; });
  }

  function openChat() {
    if (!menu.hidden) setMenu(false);
    setFloatingActions(false);
    resetChatFlow();
    chatBackdrop.hidden = false;
    setChatBackgroundInert(true);
    requestAnimationFrame(() => $('[data-chat-close]', chatDialog).focus({ preventScroll: true }));
  }

  function closeChat(returnFocus = true) {
    if (chatBackdrop.hidden) return;
    chatBackdrop.hidden = true;
    setChatBackgroundInert(false);
    resumePendingSiteTextFill();
    if (returnFocus) floatingChatToggle.focus({ preventScroll: true });
    requestAnimationFrame(attemptAutomaticRegistrationIfReady);
  }

  chatOptions.addEventListener('click', event => {
    const option = event.target.closest('[data-chat-choice]');
    if (!option) return;
    const topic = CHAT_FLOW.topics[option.dataset.chatChoice];
    if (!topic) return;
    addChatMessage(topic.label, true);
    addChatMessage(topic.response);
    chatOptions.hidden = true;
    chatRegistration.hidden = topic.next !== 'registration';
    chatReset.hidden = topic.next === 'registration';
    if (!chatReset.hidden) requestAnimationFrame(() => chatReset.focus({ preventScroll: true }));
    if (!chatRegistration.hidden) requestAnimationFrame(() => chatRegistration.focus({ preventScroll: true }));
    requestAnimationFrame(() => { chatConversation.scrollTop = chatConversation.scrollHeight; });
  });
  chatForm.addEventListener('submit', event => {
    event.preventDefault();
    const message = chatInput.value.trim();
    if (!message) return;
    addChatMessage(message, true);
    chatInput.value = '';
    chatInput.focus({ preventScroll: true });
  });
  chatReset.addEventListener('click', resetChatFlow);
  $('[data-chat-close]', chatDialog).addEventListener('click', () => closeChat());
  chatRegistration.addEventListener('click', () => {
    closeChat(false);
    openBooking(chatRegistration, { modal: true });
  });
  chatBackdrop.addEventListener('click', event => {
    if (event.target === chatBackdrop) closeChat();
  });

  function setFloatingActions(open, returnFocus = false) {
    floatingActions.hidden = !open;
    floatingChatToggle.setAttribute('aria-expanded', String(open));
    floatingChatToggle.setAttribute('aria-label', open ? 'Close quick actions' : 'Open quick actions');
    if (open) {
      requestAnimationFrame(() => $('[data-floating-action]', floatingActions)?.focus({ preventScroll: true }));
    } else if (returnFocus) {
      floatingChatToggle.focus({ preventScroll: true });
    }
  }
  floatingChatToggle.addEventListener('click', () => setFloatingActions(floatingActions.hidden));
  floatingActions.addEventListener('click', event => {
    const action = event.target.closest('[data-floating-action]');
    if (!action) return;
    const type = action.dataset.floatingAction;
    setFloatingActions(false, true);
    if (type === 'chat') openChat();
    if (type === 'call') showToast('Clinic phone details have not been confirmed yet.');
    if (type === 'registration') openBooking(action, { modal: true });
  });
  document.addEventListener('pointerdown', event => {
    if (floatingActions.hidden || floatingActions.contains(event.target) || floatingChatToggle.contains(event.target)) return;
    setFloatingActions(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !chatBackdrop.hidden) {
      event.preventDefault();
      closeChat();
      return;
    }
    if (event.key === 'Escape' && !floatingActions.hidden) {
      setFloatingActions(false, true);
      return;
    }
    if (event.key !== 'Tab' || chatBackdrop.hidden) return;
    const focusable = $$('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])', chatDialog)
      .filter(node => !node.closest('[hidden]') && node.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });
  const themeToggle = $('.theme-toggle');
  const themeToggleIcon = $('img', themeToggle);
  const brandLogo = $('.brand img');
  const menuIcon = $('.menu-toggle img');
  const themeColorMeta = $('meta[name="theme-color"]');
  let themeTransitionTimer;
  function applyTheme(theme, animate = false) {
    const light = theme === 'light';
    if (animate && !reducedMotion) {
      document.body.classList.add('theme-transition');
      window.clearTimeout(themeTransitionTimer);
      themeTransitionTimer = window.setTimeout(() => document.body.classList.remove('theme-transition'), 360);
    }
    document.body.dataset.theme = theme;
    themeToggle.setAttribute('aria-label', light ? 'Switch to dark color theme' : 'Switch to light color theme');
    themeToggleIcon.src = light ? '/assets/moon.svg' : '/assets/sun.svg';
    brandLogo.src = light ? '/assets/logo-burgundy.svg' : '/assets/logo.svg';
    menuIcon.src = light ? '/assets/menu-burgundy.svg' : '/assets/menu.svg';
    if (themeColorMeta) themeColorMeta.content = light ? '#F9F6EC' : '#191919';
  }
  applyTheme(document.body.dataset.theme || 'dark');
  themeToggle.addEventListener('click', () => {
    applyTheme(document.body.dataset.theme === 'light' ? 'dark' : 'light', true);
  });

  const booking = $('#booking');
  const bookingForm = $('#booking-form');
  const panels = $$('[data-panel]', bookingForm);
  const stepButtons = $$('[data-step-target]', bookingForm);
  const bookingBack = $('[data-booking-back]');
  const bookingStatus = $('.form-status', bookingForm);
  const bookingDialog = $('#registration-dialog');
  const bookingDialogPanel = $('[data-registration-dialog-panel]', bookingDialog);
  const bookingClose = $('[data-booking-close]', booking);
  const treatmentSelect = $('[name="treatment"]', bookingForm);
  const specialistSelect = $('[name="specialist"]', bookingForm);
  const countryToggle = $('.country-toggle');
  const countryMenu = $('#country-menu');
  const countrySearch = $('#country-search');
  const countryOptions = $('.country-options');
  const countryEmpty = $('.country-empty');
  const countryDial = $('.country-dial');
  const countryFlag = $('.country-flag');
  const phoneInput = $('#booking-phone');
  const automaticRegistrationKey = 'petrosyan-registration-popup-shown';
  let automaticRegistrationFallbackStatus = '';
  let automaticRegistrationPending = false;
  let automaticRegistrationTimer = 0;
  let bookingPlaceholder = null;
  let bookingDialogReturnFocus = null;
  let bookingDialogReturnScroll = 0;

  function getAutomaticRegistrationStatus() {
    try { return sessionStorage.getItem(automaticRegistrationKey) || automaticRegistrationFallbackStatus; }
    catch { return automaticRegistrationFallbackStatus; }
  }

  function setAutomaticRegistrationStatus(status) {
    automaticRegistrationFallbackStatus = status;
    try { sessionStorage.setItem(automaticRegistrationKey, status); } catch { /* Session storage can be unavailable in private modes. */ }
  }

  function attemptAutomaticRegistrationIfReady() {
    if (!automaticRegistrationPending || getAutomaticRegistrationStatus()) return;
    if (!chatBackdrop.hidden || bookingDialog.open || !cameraScreen.hidden || !menu.hidden) return;
    automaticRegistrationPending = false;
    setAutomaticRegistrationStatus('automatic');
    openBooking(null, { modal: true, automatic: true });
  }

  function startAutomaticRegistrationTimer() {
    if (getAutomaticRegistrationStatus()) return;
    automaticRegistrationTimer = window.setTimeout(() => {
      automaticRegistrationPending = true;
      attemptAutomaticRegistrationIfReady();
    }, 40000);
  }

  if (document.readyState === 'complete') startAutomaticRegistrationTimer();
  else window.addEventListener('load', startAutomaticRegistrationTimer, { once: true });
  const countryCodeInput = $('[name="phoneCountry"]');
  const photoField = $('[data-photo-field]');
  const photoPreviews = $('[data-photo-previews]');
  const photoStatus = $('[data-photo-status]');
  const cameraScreen = $('#facial-camera');
  const cameraVideo = $('[data-camera-video]');
  const cameraWaiting = $('[data-camera-waiting]');
  const cameraLoading = $('[data-camera-loading]');
  const faceGuide = $('[data-face-guide]');
  const cameraOverlay = $('.camera-overlay');
  const cameraError = $('[data-camera-error]');
  const cameraCount = $('[data-camera-count]');
  const cameraRemaining = $('[data-camera-remaining]');
  const cameraResults = $('[data-camera-results]');
  const cameraTake = $('[data-camera-take]');
  const cameraDone = $('[data-camera-done]');
  const cameraCanvas = $('[data-camera-canvas]');
  const cameraInstruction = $('[data-camera-instruction]');
  const FACIAL_ANALYSIS_SERVICES = new Set(['Personal consultation']); // The supplied treatment screen shows APPEND IMAGE for this experience; add confirmed services here.
  const cameraDirections = [
    'Center your face within the oval guide',
    'Turn slightly to your left',
    'Turn slightly to your right',
    'Turn to your left profile',
    'Turn to your right profile'
  ];
  const capturedByExperience = new Map();
  let activePhotos = [];
  let cameraStream = null;
  let cameraIndex = 0;
  let cameraReviewMode = false;
  let cameraRequestId = 0;
  let submitting = false;
  const cameraBookingSessionKey = 'petrosyan-camera-booking-session';

  function blobAsDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error || new Error('Could not preserve a captured photo.'));
      reader.readAsDataURL(blob);
    });
  }

  async function storeCameraBookingSession(index) {
    window.clearTimeout(automaticRegistrationTimer);
    automaticRegistrationPending = false;
    if (!getAutomaticRegistrationStatus()) setAutomaticRegistrationStatus('manual');
    const fields = Object.fromEntries($$('[name]', bookingForm).map(field => [
      field.name,
      field.type === 'checkbox' ? field.checked : field.value
    ]));
    const photosByTreatment = {};
    for (const [experience, photos] of capturedByExperience) {
      photosByTreatment[experience] = await Promise.all(photos.map(async photo => {
        if (!photo) return null;
        const dataUrl = photo.dataUrl || (photo.url?.startsWith('data:') ? photo.url : '') || (photo.blob ? await blobAsDataUrl(photo.blob) : '');
        return dataUrl ? { dataUrl } : null;
      }));
    }
    const snapshot = {
      fields,
      // The photo capture control lives in booking step 02; return to that exact step.
      step: 2,
      outcome: bookingForm.dataset.outcome === 'true',
      modal: bookingDialog.open,
      scrollY: window.scrollY,
      theme: document.body.dataset.theme || 'dark',
      photosByTreatment,
      returnUrl: window.location.href
    };
    sessionStorage.setItem(cameraBookingSessionKey, JSON.stringify(snapshot));
    sessionStorage.setItem('petrosyan-camera-start-explicit', '1');
    sessionStorage.setItem('petrosyan-camera-return-pending', '1');
    const cameraUrl = new URL('/facial-analysis.html', window.location.origin);
    cameraUrl.searchParams.set('start', '1');
    if (Number.isInteger(index)) cameraUrl.searchParams.set('index', String(index));
    window.location.assign(cameraUrl.href);
  }

  function restoreCameraBookingSession() {
    const url = new URL(window.location.href);
    let returnPending = false;
    try { returnPending = sessionStorage.getItem('petrosyan-camera-return-pending') === '1'; } catch { returnPending = false; }
    if (!url.searchParams.has('camera-return') && !returnPending) return;
    try { sessionStorage.removeItem('petrosyan-camera-return-pending'); } catch { /* Session storage can be unavailable. */ }
    let snapshot;
    try { snapshot = JSON.parse(sessionStorage.getItem(cameraBookingSessionKey) || 'null'); }
    catch { snapshot = null; }
    if (!snapshot) return;
    Object.entries(snapshot.fields || {}).forEach(([name, value]) => {
      const field = $('[name="' + CSS.escape(name) + '"]', bookingForm);
      if (!field) return;
      if (field.type === 'checkbox') field.checked = Boolean(value);
      else field.value = value;
    });
    Object.entries(snapshot.photosByTreatment || {}).forEach(([experience, photos]) => {
      capturedByExperience.set(experience, (photos || []).map(photo => photo?.dataUrl ? {
        dataUrl: photo.dataUrl,
        url: photo.dataUrl,
        blob: null
      } : null));
    });
    applyTheme(snapshot.theme || 'dark');
    updatePhotoRequirement();
    if (snapshot.modal) {
      openBooking(null, { modal: true });
      bookingDialogReturnScroll = Number(snapshot.scrollY) || 0;
    }
    // The camera route is launched from the optional-photo area in step 02.
    changeBookingStep(2);
    if (snapshot.outcome) {
      bookingForm.dataset.outcome = 'true';
      bookingStatus.textContent = 'Online booking is not connected yet, so no appointment request was sent.';
    }
    if (snapshot.modal) bookingDialogReturnScroll = Number(snapshot.scrollY) || 0;
    else requestAnimationFrame(() => booking.scrollIntoView({ behavior: 'auto', block: 'start' }));
  }

  const countries = [
    ['AM', 'Armenia', '+374'], ['US', 'United States', '+1'], ['CA', 'Canada', '+1'],
    ['GB', 'United Kingdom', '+44'], ['FR', 'France', '+33'], ['DE', 'Germany', '+49'],
    ['RU', 'Russia', '+7'], ['AE', 'United Arab Emirates', '+971'], ['GE', 'Georgia', '+995'],
    ['IR', 'Iran', '+98'], ['TR', 'Türkiye', '+90'], ['GR', 'Greece', '+30'],
    ['IT', 'Italy', '+39'], ['ES', 'Spain', '+34'], ['NL', 'Netherlands', '+31'],
    ['BE', 'Belgium', '+32'], ['AT', 'Austria', '+43'], ['CH', 'Switzerland', '+41'],
    ['SE', 'Sweden', '+46'], ['NO', 'Norway', '+47'], ['DK', 'Denmark', '+45'],
    ['PL', 'Poland', '+48'], ['UA', 'Ukraine', '+380'], ['KZ', 'Kazakhstan', '+7'],
    ['IL', 'Israel', '+972'], ['CY', 'Cyprus', '+357'], ['AU', 'Australia', '+61'],
    ['JP', 'Japan', '+81'], ['CN', 'China', '+86'], ['IN', 'India', '+91'],
    ['BR', 'Brazil', '+55'], ['LB', 'Lebanon', '+961'], ['QA', 'Qatar', '+974'],
    ['SA', 'Saudi Arabia', '+966'], ['KW', 'Kuwait', '+965'], ['IQ', 'Iraq', '+964'],
    ['EG', 'Egypt', '+20'], ['AZ', 'Azerbaijan', '+994'], ['CZ', 'Czechia', '+420'],
    ['PT', 'Portugal', '+351'], ['RO', 'Romania', '+40'], ['BG', 'Bulgaria', '+359'],
    ['RS', 'Serbia', '+381'], ['MD', 'Moldova', '+373'], ['AR', 'Argentina', '+54'],
    ['MX', 'Mexico', '+52'], ['KR', 'South Korea', '+82'], ['SG', 'Singapore', '+65'],
    ['ZA', 'South Africa', '+27'], ['TH', 'Thailand', '+66'], ['IE', 'Ireland', '+353']
  ];
  function setBackgroundInert(inert) {
    const backgroundNodes = [
      $('.announcement'), $('.site-header'), ...$$('main > :not(#booking):not(#facial-camera)'),
      $('.site-footer'), $('.floating-actions'), $('.floating-chat'), chatBackdrop
    ].filter(Boolean);
    backgroundNodes.forEach(node => { node.inert = inert; });
    booking.inert = inert;
    cameraScreen.inert = false;
    if (!inert) resumePendingSiteTextFill();
  }

  function changeBookingStep(step) {
    bookingForm.dataset.step = String(step);
    delete bookingForm.dataset.outcome;
    panels.forEach(panel => {
      const active = Number(panel.dataset.panel) === step;
      panel.hidden = !active;
      panel.classList.toggle('active', active);
    });
    if (siteTextFillReady) prepareSiteTextFillIn(panels.find(panel => Number(panel.dataset.panel) === step));
    stepButtons.forEach(button => {
      const active = Number(button.dataset.stepTarget) === step;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    bookingBack.hidden = step !== 2;
    bookingStatus.textContent = '';
  }

  function skipBookingStep() {
    stopCamera();
    cameraScreen.hidden = true;
    cameraScreen.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('booking-open');
    setBackgroundInert(false);
    if (bookingDialog.open) {
      setBackgroundInert(true);
      booking.inert = false;
    }
    bookingForm.dataset.outcome = 'true';
    bookingStatus.textContent = 'Online booking is not connected yet, so no appointment request was sent.';
    requestAnimationFrame(() => booking.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' }));
  }

  function setFieldError(field, message = '') {
    const error = field.getAttribute('aria-describedby') && $(`#${field.getAttribute('aria-describedby')}`);
    field.setCustomValidity(message);
    if (error) {
      error.textContent = message;
      error.hidden = !message;
    }
    field.setAttribute('aria-invalid', String(Boolean(message)));
  }

  function validatePersonalDetails() {
    const name = $('[name="name"]', bookingForm);
    const digits = phoneInput.value.replace(/\D/g, '');
    const nameError = name.value.trim() ? '' : 'Please enter your name.';
    const phoneError = digits.length < 7 || digits.length > 15 ? 'Enter a phone number with 7 to 15 digits.' : '';
    setFieldError(name, nameError);
    setFieldError(phoneInput, phoneError);
    if (nameError || phoneError) {
      const firstInvalid = nameError ? name : phoneInput;
      firstInvalid.focus({ preventScroll: true });
      firstInvalid.reportValidity();
      return false;
    }
    return true;
  }

  function updatePhotoRequirement() {
    const experience = treatmentSelect.value;
    const requiredForAnalysis = FACIAL_ANALYSIS_SERVICES.has(experience);
    photoField.hidden = !requiredForAnalysis;
    activePhotos = capturedByExperience.get(experience) || [];
    renderPhotoPreviews();
    photoStatus.hidden = true;
  }

  function renderPhotoPreviews() {
    photoPreviews.replaceChildren();
    const hasPhotos = activePhotos.some(Boolean);
    photoPreviews.hidden = !hasPhotos;
    activePhotos.forEach((photo, index) => {
      if (!photo) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'photo-preview';
      button.setAttribute('aria-label', `Retake photo ${index + 1}`);
      button.title = `Retake photo ${index + 1}`;
      const image = document.createElement('img');
      image.src = photo.url;
      image.alt = `Captured facial photo ${index + 1}`;
      const number = document.createElement('span');
      number.textContent = String(index + 1).padStart(2, '0');
      button.append(image, number);
      button.addEventListener('click', () => openCamera(index));
      photoPreviews.append(button);
    });
    const empty = $('.append-image-empty');
    empty.hidden = hasPhotos;
  }

  function openBooking(trigger = null, { modal = false, automatic = false } = {}) {
    if (!automatic && !getAutomaticRegistrationStatus()) {
      window.clearTimeout(automaticRegistrationTimer);
      automaticRegistrationPending = false;
      setAutomaticRegistrationStatus('manual');
    }
    const suggestedTreatment = trigger?.dataset.treatment;
    const specialist = trigger?.dataset.specialist;
    if (suggestedTreatment && [...treatmentSelect.options].some(option => option.value === suggestedTreatment || option.textContent === suggestedTreatment)) {
      treatmentSelect.value = suggestedTreatment;
    }
    if (specialist) specialistSelect.value = specialist;
    if (!menu.hidden) setMenu(false);
    changeBookingStep(1);
    updatePhotoRequirement();
    setCountryMenu(false);
    if (modal) {
      if (!bookingDialog.open) {
        bookingDialogReturnFocus = trigger?.closest('#floating-actions, #quick-chat')
          ? floatingChatToggle
          : trigger || document.activeElement;
        bookingDialogReturnScroll = window.scrollY;
        if (!bookingPlaceholder) {
          bookingPlaceholder = document.createComment('Registration form position');
          booking.before(bookingPlaceholder);
        }
        bookingDialogPanel.append(booking);
        bookingClose.hidden = false;
        document.body.classList.add('registration-modal-open');
        bookingDialog.showModal();
        setBackgroundInert(true);
        booking.inert = false;
        requestAnimationFrame(() => bookingClose.focus({ preventScroll: true }));
      }
      return;
    }
    requestAnimationFrame(() => booking.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' }));
  }

  function closeBookingModal(returnFocus = true) {
    if (!bookingDialog.open) return;
    bookingDialog.close();
    document.body.classList.remove('registration-modal-open');
    bookingClose.hidden = true;
    setBackgroundInert(false);
    if (bookingPlaceholder?.isConnected) bookingPlaceholder.before(booking);
    requestAnimationFrame(() => {
      window.scrollTo({ top: bookingDialogReturnScroll, behavior: 'auto' });
      if (returnFocus && bookingDialogReturnFocus?.isConnected) bookingDialogReturnFocus.focus({ preventScroll: true });
      attemptAutomaticRegistrationIfReady();
    });
  }

  bookingClose.addEventListener('click', () => closeBookingModal());
  bookingDialog.addEventListener('click', event => {
    if (event.target === bookingDialog) closeBookingModal();
  });
  bookingDialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeBookingModal();
  });

  function renderCameraProgress() {
    const capturedCount = activePhotos.filter(Boolean).length;
    const complete = capturedCount === 5 && cameraReviewMode;
    cameraCount.textContent = complete ? '05/05' : `${String(cameraIndex + 1).padStart(2, '0')}/05`;
    cameraRemaining.textContent = complete ? '5 photos captured' : `${Math.max(0, 4 - cameraIndex)} photos remaining`;
    cameraInstruction.textContent = complete ? 'Your photos are ready' : cameraDirections[cameraIndex];
    faceGuide.dataset.step = String(cameraIndex);
    cameraOverlay.hidden = complete;
    cameraResults.hidden = !complete;
    cameraResults.replaceChildren();
    if (complete) {
      cameraVideo.hidden = true;
      cameraWaiting.hidden = true;
      cameraLoading.hidden = true;
      faceGuide.hidden = true;
      activePhotos.forEach((photo, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'camera-result';
        button.dataset.retakeIndex = String(index);
        button.setAttribute('aria-label', `Retake photo ${index + 1}`);
        const image = document.createElement('img');
        image.src = photo.url;
        image.alt = `Captured angle ${index + 1}`;
        button.append(image);
        cameraResults.append(button);
      });
      cameraTake.hidden = true;
      cameraDone.hidden = false;
      $('.camera-skip').hidden = false;
    } else {
      cameraVideo.hidden = !cameraStream;
      cameraWaiting.hidden = Boolean(cameraStream);
      faceGuide.hidden = false;
      cameraTake.hidden = false;
      cameraDone.hidden = true;
      $('.camera-skip').hidden = false;
    }
  }

  function stopCamera() {
    cameraRequestId++;
    if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
    cameraVideo.srcObject = null;
    cameraVideo.hidden = true;
    cameraWaiting.hidden = true;
    cameraLoading.hidden = true;
    cameraTake.disabled = false;
    cameraTake.innerHTML = 'TAKE PHOTO <span aria-hidden="true">→</span>';
  }

  function nextUncapturedIndex() {
    return activePhotos.findIndex(photo => !photo);
  }

  function openCamera(index) {
    if (!FACIAL_ANALYSIS_SERVICES.has(treatmentSelect.value)) return;
    void storeCameraBookingSession(index).catch(() => {
      bookingStatus.textContent = 'Your details could not be saved for the camera step in this browser session. Please try again.';
    });
  }

  function returnToBooking() {
    stopCamera();
    cameraScreen.hidden = true;
    cameraScreen.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('booking-open');
    setBackgroundInert(false);
    renderPhotoPreviews();
    requestAnimationFrame(() => $('[data-camera-open]').focus({ preventScroll: true }));
  }

  async function requestCamera() {
    if (cameraScreen.hidden) return false;
    if (cameraStream) return true;
    cameraWaiting.hidden = false;
    cameraLoading.hidden = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraWaiting.hidden = true;
      cameraLoading.hidden = true;
      cameraTake.disabled = false;
      cameraTake.innerHTML = 'TRY AGAIN <span aria-hidden="true">→</span>';
      cameraError.textContent = 'Camera access is not available in this browser. You can skip this optional step.';
      cameraError.hidden = false;
      return false;
    }
    const requestId = ++cameraRequestId;
    cameraTake.disabled = true;
    cameraTake.textContent = 'OPENING CAMERA…';
    cameraError.hidden = true;
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1440 } }
      });
      if (requestId !== cameraRequestId || cameraScreen.hidden) {
        stream.getTracks().forEach(track => track.stop());
        return false;
      }
      cameraStream = stream;
      cameraVideo.srcObject = stream;
      cameraVideo.hidden = false;
      faceGuide.hidden = false;
      await cameraVideo.play();
      await waitForCameraDimensions(cameraVideo);
      if (requestId !== cameraRequestId || cameraScreen.hidden) {
        stream.getTracks().forEach(track => track.stop());
        return false;
      }
      cameraWaiting.hidden = true;
      cameraLoading.hidden = true;
      cameraTake.disabled = false;
      cameraTake.innerHTML = 'TAKE PHOTO <span aria-hidden="true">→</span>';
      return true;
    } catch (error) {
      if (requestId !== cameraRequestId || cameraScreen.hidden) {
        if (stream) stream.getTracks().forEach(track => track.stop());
        return false;
      }
      if (stream) stream.getTracks().forEach(track => track.stop());
      if (cameraStream === stream) cameraStream = null;
      cameraVideo.srcObject = null;
      cameraVideo.hidden = true;
      cameraWaiting.hidden = true;
      cameraLoading.hidden = true;
      cameraTake.disabled = false;
      cameraTake.innerHTML = 'TRY AGAIN <span aria-hidden="true">→</span>';
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        cameraError.textContent = 'Camera access was not granted. Allow camera access in your browser settings or skip this optional step.';
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        cameraError.textContent = 'No front-facing camera was found. You can skip this optional step.';
      } else if (error.name === 'OverconstrainedError') {
        cameraError.textContent = 'No front-facing camera is available. You can skip this optional step.';
      } else if (error.name === 'NotReadableError' || error.name === 'AbortError') {
        cameraError.textContent = 'The camera is unavailable right now. Close other apps using it, then try again.';
      } else {
        cameraError.textContent = 'The camera could not be started. You can try again or skip this optional step.';
      }
      cameraError.hidden = false;
      return false;
    }
  }

  function waitForCameraDimensions(video) {
    if (video.videoWidth > 0 && video.videoHeight > 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let timeoutId;
      const cleanup = () => {
        window.clearTimeout(timeoutId);
        video.removeEventListener('loadedmetadata', checkReady);
        video.removeEventListener('loadeddata', checkReady);
        video.removeEventListener('resize', checkReady);
        video.removeEventListener('error', fail);
      };
      const checkReady = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          cleanup();
          resolve();
        }
      };
      const fail = () => {
        cleanup();
        reject(new Error('The camera preview did not provide video dimensions.'));
      };
      video.addEventListener('loadedmetadata', checkReady);
      video.addEventListener('loadeddata', checkReady);
      video.addEventListener('resize', checkReady);
      video.addEventListener('error', fail, { once: true });
      timeoutId = window.setTimeout(fail, 10000);
      checkReady();
    });
  }

  async function capturePhoto() {
    if (!cameraStream) {
      await requestCamera();
      return;
    }
    const width = cameraVideo.videoWidth;
    const height = cameraVideo.videoHeight;
    if (!width || !height) {
      cameraError.textContent = 'The camera preview is not ready yet. Please try again.';
      cameraError.hidden = false;
      return;
    }
    try {
      cameraCanvas.width = width;
      cameraCanvas.height = height;
      const context = cameraCanvas.getContext('2d');
      context.translate(width, 0);
      context.scale(-1, 1);
      context.drawImage(cameraVideo, 0, 0, width, height);
      const blob = await new Promise((resolve, reject) => cameraCanvas.toBlob(result => result ? resolve(result) : reject(new Error('Photo capture failed')), 'image/jpeg', .88));
      const url = URL.createObjectURL(blob);
      const previous = activePhotos[cameraIndex];
      if (previous?.url) URL.revokeObjectURL(previous.url);
      activePhotos[cameraIndex] = { blob, url };
      capturedByExperience.set(treatmentSelect.value, activePhotos);
      const next = nextUncapturedIndex();
      if (next < 0) {
        stopCamera();
        cameraIndex = 4;
        cameraReviewMode = true;
        renderCameraProgress();
      } else {
        cameraIndex = next;
        cameraReviewMode = false;
        renderCameraProgress();
      }
      cameraError.hidden = true;
    } catch {
      cameraError.textContent = 'This photo could not be captured. Please try again.';
      cameraError.hidden = false;
    }
  }

  function renderCountries(query = '') {
    const normalized = query.trim().toLowerCase();
    const matches = countries.filter(([code, name, dial]) => `${name} ${dial} ${code}`.toLowerCase().includes(normalized));
    countryOptions.replaceChildren();
    matches.forEach(([code, name, dial]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'country-option';
      button.setAttribute('role', 'option');
      button.dataset.country = code;
      button.dataset.dial = dial;
      button.innerHTML = `<span aria-hidden="true">${flagFor(code)}</span><span>${name}</span><b>${dial}</b>`;
      button.addEventListener('click', () => {
        countryFlag.textContent = button.firstElementChild.textContent;
        countryDial.textContent = dial;
        countryCodeInput.value = dial;
        countryToggle.setAttribute('aria-label', `Choose phone country, ${name} ${dial}`);
        countryMenu.hidden = true;
        countryToggle.setAttribute('aria-expanded', 'false');
        countrySearch.value = '';
        renderCountries();
        phoneInput.focus({ preventScroll: true });
      });
      countryOptions.append(button);
    });
    countryEmpty.hidden = matches.length > 0;
  }

  function setCountryMenu(open) {
    countryMenu.hidden = !open;
    countryToggle.setAttribute('aria-expanded', String(open));
    if (open) {
      countrySearch.value = '';
      renderCountries();
      requestAnimationFrame(() => countrySearch.focus({ preventScroll: true }));
    }
  }

  function flagFor(code) {
    return String.fromCodePoint(...[...code].map(letter => 127397 + letter.charCodeAt(0)));
  }

  function trapCameraFocus(event) {
    if (cameraScreen.hidden) return;
    if (event.key === 'Escape') {
      returnToBooking();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = $$('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href]', cameraScreen)
      .filter(element => !element.hidden && element.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  $$('[data-book]').forEach(button => button.addEventListener('click', () => openBooking(button)));
  $$('a[href="#booking"]').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    openBooking(link);
  }));
  $('.camera-close').addEventListener('click', returnToBooking);
  document.addEventListener('keydown', trapCameraFocus);

  $('.form-next').addEventListener('click', () => {
    if (validatePersonalDetails()) changeBookingStep(2);
  });
  bookingBack.addEventListener('click', () => {
    changeBookingStep(1);
    $('[name="name"]', bookingForm).focus({ preventScroll: true });
  });
  stepButtons.forEach(button => button.addEventListener('click', () => {
    const target = Number(button.dataset.stepTarget);
    if (target === 1) changeBookingStep(1);
    else if (validatePersonalDetails()) changeBookingStep(2);
  }));
  bookingForm.addEventListener('submit', event => {
    event.preventDefault();
    if (submitting || !bookingForm.reportValidity()) return;
    submitting = true;
    bookingStatus.textContent = 'Online booking is not connected yet, so no appointment request was sent.';
    submitting = false;
  });
  $('[name="name"]', bookingForm).addEventListener('input', event => setFieldError(event.currentTarget));
  phoneInput.addEventListener('input', () => {
    const digits = phoneInput.value.replace(/[^\d\s().-]/g, '');
    if (phoneInput.value !== digits) {
      const cursor = phoneInput.selectionStart;
      phoneInput.value = digits;
      phoneInput.setSelectionRange(Math.max(0, cursor - 1), Math.max(0, cursor - 1));
    }
    setFieldError(phoneInput);
  });
  phoneInput.addEventListener('blur', () => {
    const digits = phoneInput.value.replace(/\D/g, '');
    if (digits.length > 0) phoneInput.value = digits.match(/.{1,3}/g).join(' ');
  });
  treatmentSelect.addEventListener('change', updatePhotoRequirement);
  countryToggle.addEventListener('click', () => setCountryMenu(countryMenu.hidden));
  countrySearch.addEventListener('input', () => renderCountries(countrySearch.value));
  countrySearch.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      setCountryMenu(false);
      countryToggle.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('.country-picker') && !countryMenu.hidden) setCountryMenu(false);
  });
  renderCountries();
  $('.form-step[data-step-target="1"]').addEventListener('click', () => setCountryMenu(false));
  $('[data-booking-skip]').addEventListener('click', skipBookingStep);
  $('[data-camera-open]').addEventListener('click', () => openCamera());
  cameraTake.addEventListener('click', capturePhoto);
  cameraDone.addEventListener('click', returnToBooking);
  $('[data-camera-skip]').addEventListener('click', skipBookingStep);
  cameraResults.addEventListener('click', event => {
    const button = event.target.closest('[data-retake-index]');
    if (button) openCamera(Number(button.dataset.retakeIndex));
  });
  window.addEventListener('pagehide', () => stopCamera());
  const today = new Date();
  $('[name="date"]', bookingForm).min = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  // Only start the supplied treatment clips while they are near the viewport.
  const treatmentVideos = $$('[data-lazy-video]');
  if ('IntersectionObserver' in window) {
    const videoObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      const video = entry.target;
      if (entry.isIntersecting) {
        if (!video.dataset.loaded) {
          video.load();
          video.dataset.loaded = 'true';
        }
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    }), { rootMargin: '120px 0px', threshold: .2 });
    treatmentVideos.forEach(video => videoObserver.observe(video));
  } else {
    treatmentVideos.forEach(video => { video.preload = 'metadata'; video.play().catch(() => {}); });
  }
  if (reducedMotion) $$('video[autoplay]').forEach(video => video.pause());

  // Let the supplied 2D pomegranate drift down and fade as Services enters view.
  const pomegranateTransition = $('.pomegranate-transition');
  const treatmentsSection = $('#treatments');
  if (pomegranateTransition && treatmentsSection && !reducedMotion) {
    let pomegranateFrame = 0;
    const updatePomegranate = () => {
      pomegranateFrame = 0;
      const top = treatmentsSection.getBoundingClientRect().top;
      const progress = Math.min(1, Math.max(0, (window.innerHeight - top) / 300));
      pomegranateTransition.style.opacity = String(1 - progress * .9);
      pomegranateTransition.style.transform = `translateY(${progress * 42}px)`;
    };
    const schedulePomegranateUpdate = () => {
      if (!pomegranateFrame) pomegranateFrame = window.requestAnimationFrame(updatePomegranate);
    };
    window.addEventListener('scroll', schedulePomegranateUpdate, { passive: true });
    window.addEventListener('resize', schedulePomegranateUpdate, { passive: true });
    updatePomegranate();
  }

  // Certificate carousel reports the visible page and moves two cards at a time.
  const certificateTrack = $('.certificate-track');
  const certificatePages = $$('.certificate-page', certificateTrack);
  const certificateCount = $('.certificate-count');
  function updateCertificateCount() {
    const pageWidth = certificateTrack.clientWidth || 1;
    const pageIndex = Math.min(certificatePages.length - 1, Math.round(certificateTrack.scrollLeft / pageWidth));
    certificateCount.innerHTML = `${String(pageIndex + 1).padStart(2, '0')} <i>/</i> ${String(certificatePages.length).padStart(2, '0')} · Swipe to explore certificates`;
  }
  function moveCertificatePage(direction) {
    const pageWidth = certificateTrack.clientWidth;
    const currentPage = Math.round(certificateTrack.scrollLeft / (pageWidth || 1));
    const targetPage = Math.max(0, Math.min(certificatePages.length - 1, currentPage + direction));
    certificateTrack.scrollTo({ left: targetPage * pageWidth, behavior: reducedMotion ? 'auto' : 'smooth' });
  }
  $('.cert-next').addEventListener('click', () => moveCertificatePage(1));
  $('.cert-prev').addEventListener('click', () => moveCertificatePage(-1));
  certificateTrack.addEventListener('scroll', updateCertificateCount, { passive: true });

  // Numerical expertise statistics count up once when their grid first enters view.
  const statisticValues = $$('[data-count-up]', $('.stats-grid')).map(element => {
    const numberNode = [...element.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
    if (!numberNode) return null;
    const finalText = numberNode.textContent.trim();
    const finalValue = Number(finalText.replaceAll(',', ''));
    return Number.isFinite(finalValue) ? { numberNode, finalText, finalValue } : null;
  }).filter(Boolean);

  function animateStatistics() {
    if (reducedMotion || !statisticValues.length) return;
    statisticValues.forEach(stat => { stat.numberNode.textContent = '1'; });
    const duration = 1800;
    const startTime = performance.now();
    function drawStatistics(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      statisticValues.forEach(stat => {
        const value = progress === 1 ? stat.finalValue : Math.max(1, Math.round(1 + (stat.finalValue - 1) * eased));
        stat.numberNode.textContent = stat.finalText.includes(',') ? value.toLocaleString('en-US') : String(value);
      });
      if (progress < 1) window.requestAnimationFrame(drawStatistics);
    }
    window.requestAnimationFrame(drawStatistics);
  }

  const statsGrid = $('.stats-grid');
  if (reducedMotion) {
    // Keep the authored final values visible without animation.
  } else if (statsGrid && statisticValues.length) {
    let statisticsStarted = false;
    let lastStatsScrollY = window.scrollY;
    let scrollingDown = false;
    let statsObserver = null;

    function cleanupStatisticsTrigger() {
      statsObserver?.disconnect();
      window.removeEventListener('scroll', updateStatsScrollDirection);
      window.removeEventListener('pagehide', cleanupStatisticsTrigger);
    }

    function startStatisticsIfReached() {
      if (statisticsStarted || !scrollingDown) return;
      const bounds = statsGrid.getBoundingClientRect();
      const visibleHeight = Math.max(0, Math.min(bounds.bottom, window.innerHeight) - Math.max(bounds.top, 0));
      const visibleRatio = bounds.height ? visibleHeight / bounds.height : 0;
      if (visibleRatio < 0.3) return;
      statisticsStarted = true;
      cleanupStatisticsTrigger();
      animateStatistics();
    }

    function updateStatsScrollDirection() {
      const currentY = window.scrollY;
      scrollingDown = currentY > lastStatsScrollY;
      lastStatsScrollY = currentY;
      startStatisticsIfReached();
    }

    if ('IntersectionObserver' in window) {
      statsObserver = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.3)) startStatisticsIfReached();
      }, { threshold: 0.3 });
      statsObserver.observe(statsGrid);
    }
    window.addEventListener('scroll', updateStatsScrollDirection, { passive: true });
    window.addEventListener('pagehide', cleanupStatisticsTrigger, { once: true });
  }

  // Five positions reuse only portraits supplied with the project; unconfirmed profile details stay generic.
  const expertStage = $('.expert-stage');
  const expertSlides = $$('.expert-slide', expertStage);
  const expertDots = $$('.dot[data-go-expert]');
  const expertRole = $('[data-expert-role]');
  const expertName = $('[data-expert-name]');
  const expertBook = $('[data-expert-book]');
  const expertControls = $$('.expert-controls button');
  const expertProfileDialog = $('#expert-profile-dialog');
  const expertProfileClose = $('[data-profile-close]', expertProfileDialog);
  const expertProfileImage = $('[data-profile-image]', expertProfileDialog);
  const expertProfileRole = $('[data-profile-role]', expertProfileDialog);
  const expertProfileName = $('[data-profile-name]', expertProfileDialog);
  const expertProfileBio = $('[data-profile-bio]', expertProfileDialog);
  const expertProfileExperience = $('[data-profile-experience]', expertProfileDialog);
  const expertProfileQualifications = $('[data-profile-qualifications]', expertProfileDialog);
  const expertProfileBook = $('[data-profile-book]', expertProfileDialog);
  const expertProfiles = expertSlides.map((slide, index) => {
    const portrait = $('img', slide);
    const isMariam = index === 1;
    const verified = slide.dataset.verified === 'true';
    return {
      id: `specialist-${index + 1}`,
      name: slide.dataset.name,
      title: slide.dataset.role,
      portrait: portrait.currentSrc || portrait.src,
      portraitAlt: portrait.alt,
      biography: isMariam
        ? 'Mariam creates evidence-led skin programs that restore clarity, strength and long-term luminosity across every life stage.'
        : 'Profile information to be provided.',
      experience: isMariam ? '9 years' : 'To be confirmed',
      qualifications: isMariam ? 'MD · Aesthetic Medicine · EADV' : 'To be confirmed',
      selectable: verified
    };
  });
  let activeExpert = 0;
  let expertAnimating = false;
  let expertProfileReturnFocus = null;
  let expertProfileReturnScroll = 0;

  function openExpertProfile(index) {
    const profile = expertProfiles[index];
    if (!profile || expertProfileDialog.open) return;
    expertProfileReturnFocus = expertSlides[index];
    expertProfileReturnScroll = window.scrollY;
    expertProfileImage.src = profile.portrait;
    expertProfileImage.alt = profile.portraitAlt;
    expertProfileRole.textContent = profile.title;
    expertProfileName.textContent = profile.name;
    expertProfileBio.textContent = profile.biography;
    expertProfileExperience.textContent = profile.experience;
    expertProfileQualifications.textContent = profile.qualifications;
    expertProfileBook.dataset.specialist = profile.selectable ? profile.name : '';
    expertProfileDialog.showModal();
    document.body.classList.add('expert-profile-open');
    requestAnimationFrame(() => expertProfileClose.focus({ preventScroll: true }));
  }

  function closeExpertProfile(restoreFocus = true) {
    if (!expertProfileDialog.open) return;
    expertProfileDialog.close();
    document.body.classList.remove('expert-profile-open');
    requestAnimationFrame(() => {
      window.scrollTo({ top: expertProfileReturnScroll, behavior: 'auto' });
      if (restoreFocus && expertProfileReturnFocus?.isConnected) expertProfileReturnFocus.focus({ preventScroll: true });
    });
  }

  expertProfileClose.addEventListener('click', () => closeExpertProfile());
  expertProfileDialog.addEventListener('click', event => {
    if (event.target === expertProfileDialog) closeExpertProfile();
  });
  expertProfileDialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeExpertProfile();
  });
  expertProfileBook.addEventListener('click', () => {
    const selectedSpecialist = expertProfileBook.dataset.specialist;
    specialistSelect.value = selectedSpecialist || '';
    closeExpertProfile(false);
    openBooking(expertSlides[activeExpert], { modal: true });
  });

  function expertPosition(index, center) {
    let position = index - center;
    const half = Math.floor(expertSlides.length / 2);
    if (position > half) position -= expertSlides.length;
    if (position < -half) position += expertSlides.length;
    return position;
  }

  function setExpertPosition(slide, position, teleport = false) {
    const width = expertStage.clientWidth || Math.min(window.innerWidth, 390);
    const magnitude = Math.abs(position);
    const size = magnitude === 0 ? 256 : magnitude === 1 ? 170 : 122;
    const offset = magnitude === 0 ? 0 : magnitude === 1 ? width * .32 : width * .48;
    slide.dataset.position = String(position);
    slide.style.setProperty('--expert-size', `${size}px`);
    slide.style.setProperty('--expert-x', `${Math.sign(position) * offset}px`);
    slide.classList.toggle('teleport', teleport);
  }

  function updateExpertDetails(animateActiveCopy = false) {
    const slide = expertSlides[activeExpert];
    const verified = Boolean(slide.dataset.verified);
    expertName.textContent = slide.dataset.name;
    expertRole.textContent = slide.dataset.role;
    if (verified) {
      expertBook.dataset.specialist = slide.dataset.name;
      expertBook.setAttribute('aria-label', `Book consultation with ${slide.dataset.name}`);
    } else {
      expertBook.removeAttribute('data-specialist');
      expertBook.setAttribute('aria-label', 'Book consultation; specialist details to be confirmed');
    }
    expertSlides.forEach((item, index) => {
      const selected = index === activeExpert;
      item.setAttribute('aria-current', selected ? 'true' : 'false');
      item.tabIndex = selected ? 0 : -1;
    });
    expertDots.forEach((dot, index) => {
      const selected = index === activeExpert;
      dot.classList.toggle('active', selected);
      dot.setAttribute('aria-current', selected ? 'true' : 'false');
    });
    if (animateActiveCopy) {
      revealSiteTextFill(expertRole);
      revealSiteTextFill(expertName);
    }
  }

  function layoutExperts(center = activeExpert) {
    expertSlides.forEach((slide, index) => setExpertPosition(slide, expertPosition(index, center)));
  }

  function shiftExpert(direction) {
    if (expertAnimating || expertSlides.length < 2) return Promise.resolve(false);
    const previous = activeExpert;
    const next = (activeExpert + direction + expertSlides.length) % expertSlides.length;
    expertAnimating = true;
    expertControls.forEach(control => { control.disabled = true; });

    expertSlides.forEach((slide, index) => {
      const nextPosition = expertPosition(index, previous) - direction;
      let destination = nextPosition;
      let teleport = false;
      if (destination < -2) { destination += expertSlides.length; teleport = true; }
      if (destination > 2) { destination -= expertSlides.length; teleport = true; }
      setExpertPosition(slide, destination, teleport);
    });

    return new Promise(resolve => window.setTimeout(() => {
      activeExpert = next;
      layoutExperts(activeExpert);
      updateExpertDetails(true);
      expertControls.forEach(control => { control.disabled = false; });
      expertAnimating = false;
      resolve(true);
    }, reducedMotion ? 0 : 570));
  }

  async function goToExpert(target) {
    if (expertAnimating) return;
    const forward = (target - activeExpert + expertSlides.length) % expertSlides.length;
    const backward = forward - expertSlides.length;
    const direction = Math.abs(forward) <= Math.abs(backward) ? 1 : -1;
    for (let step = 0; step < Math.min(Math.abs(forward), Math.abs(backward)); step++) {
      await shiftExpert(direction);
    }
  }

  layoutExperts();
  updateExpertDetails();
  let suppressExpertClickUntil = 0;
  expertSlides.forEach(slide => slide.addEventListener('click', () => {
    if (Date.now() < suppressExpertClickUntil) return;
    const index = Number(slide.dataset.expert);
    void goToExpert(index).then(() => openExpertProfile(index));
  }));
  expertDots.forEach(dot => dot.addEventListener('click', () => goToExpert(Number(dot.dataset.goExpert))));
  $('.expert-prev').addEventListener('click', () => shiftExpert(-1));
  $('.expert-next').addEventListener('click', () => shiftExpert(1));
  window.addEventListener('resize', () => layoutExperts());
  let expertTouchStart = null;
  expertStage.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' || event.pointerType === 'pen') expertTouchStart = event.clientX;
  }, { passive: true });
  expertStage.addEventListener('pointerup', event => {
    if (expertTouchStart === null) return;
    const delta = event.clientX - expertTouchStart;
    expertTouchStart = null;
    if (Math.abs(delta) > 42) {
      suppressExpertClickUntil = Date.now() + 450;
      void shiftExpert(delta < 0 ? 1 : -1);
    }
  }, { passive: true });
  expertStage.addEventListener('pointercancel', () => { expertTouchStart = null; }, { passive: true });

  // Story content is kept separate from the viewer so real image URLs can be
  // dropped in later without changing playback behavior.
  const storyHighlights = [
    { id: 'lamination', title: 'Lamination', stories: [
      { imageUrl: null, background: '#633446', durationMs: 18000 },
      { imageUrl: null, background: '#98745e', durationMs: 18000 },
      { imageUrl: null, background: '#4e5960', durationMs: 18000 }
    ] },
    { id: 'needle-hair-removal', title: 'Needle Hair Removal', stories: [
      { imageUrl: null, background: '#78553f', durationMs: 18000 },
      { imageUrl: null, background: '#4c6260', durationMs: 18000 },
      { imageUrl: null, background: '#7b687a', durationMs: 18000 },
      { imageUrl: null, background: '#8b744d', durationMs: 18000 },
      { imageUrl: null, background: '#465b70', durationMs: 18000 }
    ] },
    { id: 'diode-laser', title: 'Diode Laser', stories: [
      { imageUrl: null, background: '#526b62', durationMs: 18000 },
      { imageUrl: null, background: '#806150', durationMs: 18000 }
    ] },
    { id: 'aesthetic-treatments', title: 'Aesthetic Treatments', stories: [
      { imageUrl: null, background: '#6d4c58', durationMs: 18000 },
      { imageUrl: null, background: '#65705b', durationMs: 18000 },
      { imageUrl: null, background: '#8b6e58', durationMs: 18000 },
      { imageUrl: null, background: '#4e5e70', durationMs: 18000 }
    ] }
  ];
  const resultButtons = $$('.result-categories [data-highlight]');
  const resultStory = $('[data-story-viewer]');
  const storyScreen = $('[data-story-screen]', resultStory);
  const storyTitle = $('[data-story-title]', resultStory);
  const storyProgress = $('[data-story-progress]', resultStory);
  const storyPlaceholder = $('[data-story-placeholder]', resultStory);
  const storyPrevious = $('[data-story-previous]', resultStory);
  const storyNext = $('[data-story-next]', resultStory);
  let selectedHighlightIndex = Math.max(0, storyHighlights.findIndex(item => item.id === resultButtons.find(button => button.classList.contains('active'))?.dataset.highlight));
  let currentStoryIndex = 0;
  let storyFrame = 0;
  let storyElapsed = 0;
  let storyStartedAt = 0;
  let storyInViewport = !('IntersectionObserver' in window);
  let storyPaused = !storyInViewport;
  let storyHeld = false;
  let holdStartedAt = 0;
  let suppressStoryClickUntil = 0;

  function cancelStoryFrame() {
    if (storyFrame) window.cancelAnimationFrame(storyFrame);
    storyFrame = 0;
  }

  function startStoryPlayback() {
    if (storyFrame || storyPaused || storyHeld || !storyInViewport) return;
    storyStartedAt = performance.now();
    storyFrame = window.requestAnimationFrame(updateStoryProgress);
  }

  function selectStoryHighlight(index) {
    selectedHighlightIndex = index;
    const highlight = storyHighlights[index];
    resultButtons.forEach(button => {
      const selected = button.dataset.highlight === highlight.id;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function renderStory() {
    const highlight = storyHighlights[selectedHighlightIndex];
    const story = highlight.stories[currentStoryIndex];
    storyTitle.textContent = highlight.title;
    storyPlaceholder.textContent = `TEMPORARY STORY ${String(currentStoryIndex + 1).padStart(2, '0')} / ${String(highlight.stories.length).padStart(2, '0')}`;
    revealSiteTextFill(resultStory);
    storyScreen.style.backgroundColor = story.background;
    storyScreen.style.backgroundImage = story.imageUrl ? `url("${story.imageUrl.replaceAll('"', '%22')}")` : 'none';
    storyProgress.replaceChildren(...highlight.stories.map((_, index) => {
      const segment = document.createElement('span');
      segment.className = `story-progress-segment${index < currentStoryIndex ? ' is-viewed' : ''}`;
      const fill = document.createElement('span');
      fill.className = 'story-progress-fill';
      segment.append(fill);
      return segment;
    }));
    storyElapsed = 0;
    storyPaused = !storyInViewport;
    cancelStoryFrame();
    startStoryPlayback();
  }

  function updateStoryProgress(now) {
    storyFrame = 0;
    if (storyPaused || storyHeld || !storyInViewport) return;
    const highlight = storyHighlights[selectedHighlightIndex];
    const story = highlight.stories[currentStoryIndex];
    const elapsed = storyElapsed + (now - storyStartedAt);
    const progress = Math.min(1, elapsed / story.durationMs);
    const currentFill = storyProgress.children[currentStoryIndex]?.firstElementChild;
    if (currentFill) currentFill.style.transform = `scaleX(${progress})`;
    if (progress >= 1) {
      currentStoryIndex = (currentStoryIndex + 1) % highlight.stories.length;
      renderStory();
      return;
    }
    storyFrame = window.requestAnimationFrame(updateStoryProgress);
  }

  function advanceStory(direction) {
    cancelStoryFrame();
    const highlight = storyHighlights[selectedHighlightIndex];
    currentStoryIndex = (currentStoryIndex + direction + highlight.stories.length) % highlight.stories.length;
    renderStory();
  }

  function pauseStory() {
    if (storyPaused) return;
    storyElapsed += performance.now() - storyStartedAt;
    storyPaused = true;
    cancelStoryFrame();
  }

  function resumeStory() {
    if (!storyPaused || !storyInViewport || storyHeld) return;
    storyPaused = false;
    startStoryPlayback();
  }

  resultButtons.forEach(button => button.addEventListener('click', () => {
    const index = storyHighlights.findIndex(item => item.id === button.dataset.highlight);
    if (index < 0) return;
    cancelStoryFrame();
    selectStoryHighlight(index);
    currentStoryIndex = 0;
    renderStory();
  }));
  storyPrevious.addEventListener('click', () => {
    if (Date.now() >= suppressStoryClickUntil) advanceStory(-1);
  });
  storyNext.addEventListener('click', () => {
    if (Date.now() >= suppressStoryClickUntil) advanceStory(1);
  });
  storyScreen.addEventListener('pointerdown', event => {
    if (event.button !== undefined && event.button !== 0) return;
    holdStartedAt = performance.now();
    storyHeld = true;
    pauseStory();
  });
  window.addEventListener('pointerup', () => {
    if (!holdStartedAt) return;
    if (performance.now() - holdStartedAt > 220) suppressStoryClickUntil = Date.now() + 450;
    holdStartedAt = 0;
    storyHeld = false;
    resumeStory();
  });
  window.addEventListener('pointercancel', () => {
    holdStartedAt = 0;
    storyHeld = false;
    resumeStory();
  });
  resultStory.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      advanceStory(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      advanceStory(1);
    }
  });
  selectStoryHighlight(selectedHighlightIndex);
  renderStory();
  if ('IntersectionObserver' in window) {
    const storyVisibilityObserver = new IntersectionObserver(entries => {
      storyInViewport = Boolean(entries[0]?.isIntersecting);
      if (storyInViewport) resumeStory();
      else pauseStory();
    }, { threshold: .2 });
    storyVisibilityObserver.observe($('#results'));
  }
  window.addEventListener('pagehide', () => {
    cancelStoryFrame();
    storyPaused = true;
  }, { once: true });

  const diaryCarousel = $('[data-diary-carousel]');
  const diaryTrack = $('[data-diary-track]', diaryCarousel);
  const diaryStatus = $('[data-diary-status]', diaryCarousel);
  const diaryCounter = $('[data-diary-counter]', diaryCarousel);
  const diaryCurrent = $('[data-diary-current]', diaryCounter);
  const diaryTotal = $('[data-diary-total]', diaryCounter);
  // Replace these video paths and review fields together when the approved review package is ready.
  const diaryReviews = [
    {
      video: '/videos/clinic-hero.mp4',
      poster: '/assets/client-interview-frame.jpg',
      videoLabel: 'CLIENT SINCE 2021',
      videoDescription: 'Client review video, first entry',
      quote: '“The confidence to still feel like myself.”',
      author: '— Sofia M.',
      cards: [
        { quote: '“Every detail feels intentional — from the welcome to the result.”', attribution: 'Anna K. / VERIFIED CLIENT' },
        { quote: '“I was listened to, never rushed. My skin has never felt so alive.”', attribution: 'Mariam A. / VERIFIED CLIENT' },
        { quote: '“Exceptional precision. No one knew, everyone noticed.”', attribution: 'Elena V. / VERIFIED CLIENT' }
      ]
    },
    {
      video: '/videos/treatment-skin.mp4',
      poster: '',
      videoLabel: 'CLIENT REVIEW',
      videoDescription: 'Client review video, second entry',
      quote: 'Review details will be added when approved content is provided.',
      author: '',
      cards: [
        { quote: 'Review content has not been provided.', attribution: 'APPROVED REVIEW COPY PENDING' },
        { quote: 'Review content has not been provided.', attribution: 'APPROVED REVIEW COPY PENDING' },
        { quote: 'Review content has not been provided.', attribution: 'APPROVED REVIEW COPY PENDING' }
      ]
    }
  ];

  const makeDiaryElement = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  const diarySlides = diaryReviews.map((review, index) => {
    const slide = makeDiaryElement('article', 'diary-slide');
    slide.dataset.diarySlide = '';
    slide.setAttribute('role', 'group');
    slide.setAttribute('aria-roledescription', 'slide');
    slide.setAttribute('aria-label', `Review ${index + 1} of ${diaryReviews.length}`);

    const feature = makeDiaryElement('div', 'diary-feature');
    const videoWrap = makeDiaryElement('div', 'diary-video-wrap');
    const video = makeDiaryElement('video', 'diary-video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.setAttribute('aria-label', review.videoDescription);
    if (review.poster) video.poster = review.poster;
    const source = makeDiaryElement('source');
    source.src = review.video;
    source.type = 'video/mp4';
    video.append(source);
    videoWrap.append(video);

    const label = makeDiaryElement('span', 'diary-video-label', review.videoLabel);
    videoWrap.append(label);
    const fallback = makeDiaryElement('div', 'diary-video-placeholder');
    fallback.hidden = true;
    fallback.setAttribute('role', 'status');
    fallback.append(makeDiaryElement('span', '', 'This review video is unavailable. Please check its file path.'));
    videoWrap.append(fallback);

    const quote = makeDiaryElement('blockquote', 'diary-text-fill', review.quote);
    feature.append(videoWrap, quote);
    if (review.author) feature.append(makeDiaryElement('p', 'diary-author', review.author));

    const cards = makeDiaryElement('div', 'diary-quotes');
    cards.setAttribute('role', 'group');
    cards.setAttribute('aria-label', 'Review details');
    review.cards.forEach(cardData => {
      const card = makeDiaryElement('article', `diary-quote-card${index === 1 ? ' is-placeholder' : ''}`);
      if (index === 0) {
        const stars = makeDiaryElement('span', 'quote-stars', '★★★★★');
        stars.setAttribute('aria-label', '5 out of 5 stars');
        card.append(stars);
      }
      card.append(makeDiaryElement('span', 'diary-text-fill diary-review-copy', cardData.quote));
      card.append(makeDiaryElement('small', '', cardData.attribution));
      cards.append(card);
    });

    slide.append(feature, cards);
    video.addEventListener('error', () => {
      video.hidden = true;
      label.hidden = true;
      fallback.hidden = false;
    });
    video.addEventListener('loadeddata', () => {
      video.hidden = false;
      label.hidden = false;
      fallback.hidden = true;
    });
    diaryTrack.append(slide);
    return { slide, video };
  });

  let activeDiaryIndex = 0;
  let diaryScrollTimer;
  let diaryIsVisible = true;
  let resumeDiaryOnReturn = false;
  const diaryReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  diaryTotal.textContent = String(diaryReviews.length).padStart(2, '0');

  function updateDiaryCounter(index, animate = false) {
    diaryCurrent.textContent = String(index + 1).padStart(2, '0');
    diaryCounter.setAttribute('aria-label', `Review ${index + 1} of ${diaryReviews.length}`);
    diaryCounter.classList.remove('is-changing');
    if (!animate || diaryReducedMotion) return;
    void diaryCurrent.offsetWidth;
    diaryCounter.classList.add('is-changing');
  }

  function revealDiaryText(index) {
    diarySlides.forEach(({ slide }) => {
      slide.querySelectorAll('.diary-text-fill').forEach(element => {
        element.classList.remove('is-revealing', 'is-filled');
      });
    });
    const targets = Array.from(diarySlides[index].slide.querySelectorAll('.diary-text-fill'));
    if (diaryReducedMotion) {
      targets.forEach(element => element.classList.add('is-filled'));
      return;
    }
    if (!targets.length) return;
    void targets[0].offsetWidth;
    targets.forEach(element => element.classList.add('is-revealing'));
  }

  function updateDiarySelection(index) {
    if (index < 0 || index >= diarySlides.length || index === activeDiaryIndex) return;
    const previousVideo = diarySlides[activeDiaryIndex].video;
    previousVideo.pause();
    try { previousVideo.currentTime = 0; } catch {}
    activeDiaryIndex = index;
    diarySlides.forEach(({ slide }, slideIndex) => {
      const isActive = slideIndex === activeDiaryIndex;
      slide.classList.toggle('is-active', isActive);
      slide.setAttribute('aria-hidden', String(!isActive));
      slide.inert = !isActive;
    });
    diaryStatus.textContent = `Review ${index + 1} of ${diarySlides.length}`;
    updateDiaryCounter(index, true);
    revealDiaryText(index);
  }

  function playActiveDiary() {
    if (!diaryIsVisible) {
      resumeDiaryOnReturn = true;
      return;
    }
    const activeVideo = diarySlides[activeDiaryIndex].video;
    try { activeVideo.currentTime = 0; } catch {}
    const playRequest = activeVideo.play();
    if (playRequest?.catch) playRequest.catch(() => {});
  }

  function selectDiaryReview(index, { play = true, scroll = true } = {}) {
    const nextIndex = (index + diarySlides.length) % diarySlides.length;
    const changed = nextIndex !== activeDiaryIndex;
    if (changed) {
      diarySlides.forEach(({ video }, videoIndex) => {
        if (videoIndex === activeDiaryIndex) return;
        video.pause();
        try { video.currentTime = 0; } catch {}
      });
      updateDiarySelection(nextIndex);
    }
    if (scroll) {
      diaryTrack.scrollTo({
        left: diarySlides[nextIndex].slide.offsetLeft,
        behavior: diaryReducedMotion ? 'auto' : 'smooth'
      });
    }
    if (play && changed) playActiveDiary();
  }

  function nearestDiarySlide() {
    const trackCenter = diaryTrack.scrollLeft + diaryTrack.clientWidth / 2;
    let nearestIndex = 0;
    let nearestDistance = Infinity;
    diarySlides.forEach(({ slide }, index) => {
      const slideCenter = slide.offsetLeft + slide.offsetWidth / 2;
      const distance = Math.abs(slideCenter - trackCenter);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = index;
      }
    });
    return nearestIndex;
  }

  function settleDiaryScroll() {
    window.clearTimeout(diaryScrollTimer);
    selectDiaryReview(nearestDiarySlide(), { play: true, scroll: false });
  }

  diaryTrack.addEventListener('scroll', () => {
    window.clearTimeout(diaryScrollTimer);
    diaryScrollTimer = window.setTimeout(settleDiaryScroll, 140);
  }, { passive: true });
  diaryTrack.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    selectDiaryReview(activeDiaryIndex + (event.key === 'ArrowRight' ? 1 : -1));
  });

  diarySlides.forEach(({ video }, index) => {
    video.addEventListener('play', () => {
      diarySlides.forEach(({ video: otherVideo }, otherIndex) => {
        if (otherIndex !== index) otherVideo.pause();
      });
    });
    video.addEventListener('ended', () => {
      if (index === activeDiaryIndex) selectDiaryReview(activeDiaryIndex + 1);
    });
  });
  diarySlides.forEach(({ slide }, index) => {
    const isActive = index === activeDiaryIndex;
    slide.classList.toggle('is-active', isActive);
    slide.setAttribute('aria-hidden', String(!isActive));
    slide.inert = !isActive;
  });
  diaryStatus.textContent = `Review 1 of ${diarySlides.length}`;
  updateDiaryCounter(activeDiaryIndex);
  revealDiaryText(activeDiaryIndex);

  if ('IntersectionObserver' in window) {
    const diaryVisibilityObserver = new IntersectionObserver(entries => {
      diaryIsVisible = Boolean(entries[0]?.isIntersecting);
      if (!diaryIsVisible) {
        const activeVideo = diarySlides[activeDiaryIndex].video;
        resumeDiaryOnReturn = !activeVideo.paused;
        activeVideo.pause();
      } else if (resumeDiaryOnReturn) {
        resumeDiaryOnReturn = false;
        const playRequest = diarySlides[activeDiaryIndex].video.play();
        if (playRequest?.catch) playRequest.catch(() => {});
      }
    }, { threshold: .15 });
    diaryVisibilityObserver.observe(diaryCarousel);
  }
  window.addEventListener('pagehide', () => diarySlides.forEach(({ video }) => video.pause()), { once: true });

  // FAQ category and query filters combine; accordion state is keyboard accessible.
  let activeFaqCategory = 'All';
  const faqItems = $$('.faq-item');
  const faqSearch = $('#faq-search');
  const faqNoResults = $('.faq-no-results');
  function filterFaqs() {
    const query = faqSearch.value.trim().toLowerCase();
    let visibleCount = 0;
    faqItems.forEach(item => {
      const categoryMatch = activeFaqCategory === 'All' || item.dataset.category === activeFaqCategory;
      const textMatch = !query || item.textContent.toLowerCase().includes(query);
      const visible = categoryMatch && textMatch;
      item.hidden = !visible;
      if (visible) visibleCount++;
    });
    faqNoResults.hidden = visibleCount > 0;
    if (siteTextFillReady) prepareSiteTextFillIn($('.faq-list'));
  }
  $$('.faq-categories button').forEach(button => button.addEventListener('click', () => {
    activeFaqCategory = button.dataset.faqCategory;
    $$('.faq-categories button').forEach(item => item.classList.toggle('active', item === button));
    filterFaqs();
    revealSiteTextFill($('.faq-list'));
  }));
  faqSearch.addEventListener('input', filterFaqs);
  faqItems.forEach(item => {
    const question = $('button', item);
    const answer = $('.faq-answer', item);
    question.addEventListener('click', () => {
      const expanded = question.getAttribute('aria-expanded') === 'true';
      question.setAttribute('aria-expanded', String(!expanded));
      $('b', question).textContent = expanded ? '+' : '−';
      answer.hidden = expanded;
      if (!expanded) prepareSiteTextFillIn(answer);
    });
  });

  // Gift-card amount/recipient preview works locally. Checkout remains explicitly unavailable.
  const amountButtons = $$('.gift-amounts button');
  const customAmount = $('#custom-amount');
  const recipientName = $('#recipient-name');
  const previewAmount = $('.gift-preview-amount');
  const buttonAmount = $('.gift-button-amount');
  const giftStatus = $('.gift-status');
  let selectedAmount = 50000;
  const formatAmount = amount => new Intl.NumberFormat('en-US').format(amount);
  const money = amount => `${formatAmount(amount)} AMD`;
  function updateGiftAmount(amount) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    selectedAmount = Math.round(amount);
    previewAmount.textContent = new Intl.NumberFormat('en-US').format(selectedAmount);
    buttonAmount.textContent = formatAmount(selectedAmount);
    amountButtons.forEach(button => button.classList.toggle('active', Number(button.dataset.amount) === selectedAmount && !customAmount.value));
  }
  amountButtons.forEach(button => button.addEventListener('click', () => {
    customAmount.value = '';
    updateGiftAmount(Number(button.dataset.amount));
  }));
  customAmount.addEventListener('input', () => {
    if (!customAmount.value) return;
    amountButtons.forEach(button => button.classList.remove('active'));
    updateGiftAmount(Number(customAmount.value));
  });
  recipientName.addEventListener('input', () => {
    const name = recipientName.value.trim();
    $('.gift-preview').setAttribute('aria-label', `Petrosyan Aesthetics gift card for ${name || 'someone special'}`);
  });
  $('.gift-buy').addEventListener('click', () => {
    giftStatus.textContent = 'Gift-card checkout is not connected yet; no purchase has been made.';
  });

  $$('[data-policy]').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    showToast(`${link.textContent} page content was not included in the supplied package.`);
  }));

  function siteTextFillCandidates(root = document) {
    const matches = [];
    if (root.nodeType === Node.ELEMENT_NODE && root.matches(siteTextFillSelector)) matches.push(root);
    matches.push(...$$(siteTextFillSelector, root));
    return [...new Set(matches)];
  }

  function canAnimateSiteText(target) {
    if (!target.textContent.trim() || target.closest('.diaries, [hidden], [inert]')) return false;
    if (target.querySelector('button, input, select, textarea')) return false;
    const serviceDetails = target.closest('.treatment-details');
    if (serviceDetails && !serviceDetails.closest('.treatment-card')?.classList.contains('is-revealed')) return false;
    return true;
  }

  function startSiteTextFill(target) {
    if (siteTextFillStarted.has(target) || !canAnimateSiteText(target)) return;
    siteTextFillObserver?.unobserve(target);
    if (siteTextFillMotion.matches) {
      target.classList.remove('site-text-fill-pending', 'site-text-fill-revealing');
      target.classList.add('site-text-fill-filled');
      siteTextFillStarted.add(target);
      return;
    }
    siteTextFillStarted.add(target);
    target.classList.remove('site-text-fill-pending');
    void target.offsetWidth;
    target.classList.add('site-text-fill-revealing');
  }

  function queueSiteTextFillFallback() {
    if (siteTextFillObserver || siteTextFillFallbackQueued) return;
    siteTextFillFallbackQueued = true;
    window.requestAnimationFrame(() => {
      siteTextFillFallbackQueued = false;
      siteTextFillTargets.forEach(target => {
        if (!target.classList.contains('site-text-fill-pending') || !canAnimateSiteText(target)) return;
        const bounds = target.getBoundingClientRect();
        if (bounds.bottom > 0 && bounds.top < window.innerHeight) startSiteTextFill(target);
      });
    });
  }

  function prepareSiteTextFillTarget(target, replay = false) {
    if (!canAnimateSiteText(target)) return;
    if (siteTextFillTargets.has(target) && !replay) return;
    siteTextFillObserver?.unobserve(target);
    target.classList.remove('site-text-fill-pending', 'site-text-fill-revealing', 'site-text-fill-filled');
    // Remove a legacy inline final color if this target was prepared by an older build.
    target.style.removeProperty('--site-fill-final');
    siteTextFillTargets.add(target);
    siteTextFillStarted.delete(target);
    if (siteTextFillMotion.matches) {
      target.classList.add('site-text-fill-filled');
      siteTextFillStarted.add(target);
    } else {
      target.classList.add('site-text-fill-pending');
      if (siteTextFillObserver) siteTextFillObserver.observe(target);
      else queueSiteTextFillFallback();
    }
  }

  function prepareSiteTextFillIn(root = document) {
    if (!siteTextFillReady) return;
    siteTextFillCandidates(root).forEach(target => prepareSiteTextFillTarget(target));
  }

  function revealSiteTextFill(root) {
    if (!siteTextFillReady) return;
    siteTextFillCandidates(root).forEach(target => prepareSiteTextFillTarget(target, true));
  }

  function resumePendingSiteTextFill() {
    if (!siteTextFillReady) return;
    if (!siteTextFillObserver) {
      queueSiteTextFillFallback();
      return;
    }
    siteTextFillTargets.forEach(target => {
      if (target.classList.contains('site-text-fill-pending') && canAnimateSiteText(target)) siteTextFillObserver.observe(target);
    });
  }

  function initializeSiteTextFill() {
    if ('IntersectionObserver' in window) {
      siteTextFillObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) startSiteTextFill(entry.target);
        });
      }, { threshold: .12 });
    } else {
      window.addEventListener('scroll', queueSiteTextFillFallback, { passive: true });
      window.addEventListener('resize', queueSiteTextFillFallback, { passive: true });
    }
    document.addEventListener('animationend', event => {
      const target = event.target;
      if (event.animationName !== 'site-text-fill' || !target.classList.contains('site-text-fill-revealing')) return;
      target.classList.remove('site-text-fill-revealing');
      target.classList.add('site-text-fill-filled');
    });
    siteTextFillReady = true;
    prepareSiteTextFillIn(document);
    queueSiteTextFillFallback();
  }

  siteTextFillMotion.addEventListener('change', event => {
    if (!event.matches) return;
    siteTextFillTargets.forEach(target => {
      siteTextFillObserver?.unobserve(target);
      target.classList.remove('site-text-fill-pending', 'site-text-fill-revealing');
      target.classList.add('site-text-fill-filled');
      siteTextFillStarted.add(target);
    });
  });

  // Prevent a fabricated language selector state and keep the initial carousel marker accurate.
  changeBookingStep(1);
  restoreCameraBookingSession();
  window.addEventListener('pageshow', event => {
    if (event.persisted) restoreCameraBookingSession();
  });
  updateCertificateCount();
  initializeSiteTextFill();
})();
