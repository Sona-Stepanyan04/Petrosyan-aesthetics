(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const sessionKey = 'petrosyan-camera-booking-session';
  const explicitStartKey = 'petrosyan-camera-start-explicit';
  const steps = [
    'Center your face within the oval guide',
    'Turn slightly to your left',
    'Turn slightly to your right',
    'Turn to your left profile',
    'Turn to your right profile'
  ];
  const cameraVideo = $('[data-camera-video]');
  const cameraWaiting = $('[data-camera-waiting]');
  const cameraLoading = $('[data-camera-loading]');
  const cameraOverlay = $('.camera-overlay');
  const faceGuide = $('[data-face-guide]');
  const cameraError = $('[data-camera-error]');
  const cameraCount = $('[data-camera-count]');
  const cameraRemaining = $('[data-camera-remaining]');
  const cameraInstruction = $('[data-camera-instruction]');
  const cameraResults = $('[data-camera-results]');
  const cameraStart = $('[data-camera-start]');
  const cameraTake = $('[data-camera-take]');
  const cameraDone = $('[data-camera-done]');
  const cameraSkip = $('[data-camera-skip]');
  const cameraCanvas = $('[data-camera-canvas]');
  let snapshot = null;
  try { snapshot = JSON.parse(sessionStorage.getItem(sessionKey) || 'null'); } catch { snapshot = null; }
  let cameraStartRequested = params.has('start') && sessionStorage.getItem(explicitStartKey) === '1';
  if (cameraStartRequested) sessionStorage.removeItem(explicitStartKey);
  if (snapshot?.theme === 'light' || snapshot?.theme === 'dark') document.body.dataset.theme = snapshot.theme;

  const experience = snapshot?.fields?.treatment || 'Personal consultation';
  const existingPhotos = snapshot?.photosByTreatment?.[experience] || [];
  const photos = Array.from({ length: 5 }, (_, index) => existingPhotos[index]?.dataUrl || null);
  const requestedIndex = params.has('index') ? Number(params.get('index')) : NaN;
  let cameraIndex = Number.isInteger(requestedIndex) && requestedIndex >= 0 && requestedIndex < 5
    ? requestedIndex
    : Math.max(0, photos.findIndex(photo => !photo));
  if (cameraIndex < 0) cameraIndex = 0;
  let reviewMode = photos.every(Boolean) && !params.has('index');
  let cameraStream = null;
  let requestSequence = 0;

  function readSession() {
    try { return JSON.parse(sessionStorage.getItem(sessionKey) || 'null') || snapshot || {}; }
    catch { return snapshot || {}; }
  }

  function saveSession({ outcome } = {}) {
    const next = readSession();
    next.photosByTreatment = next.photosByTreatment || {};
    next.photosByTreatment[experience] = photos.map(dataUrl => dataUrl ? { dataUrl } : null);
    if (outcome) {
      next.step = 2;
      next.outcome = true;
    }
    sessionStorage.setItem(sessionKey, JSON.stringify(next));
    snapshot = next;
  }

  function stopCamera() {
    requestSequence++;
    if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
    cameraVideo.pause();
    cameraVideo.srcObject = null;
    cameraVideo.hidden = true;
    cameraWaiting.hidden = true;
    cameraLoading.hidden = true;
  }

  function render() {
    const complete = photos.every(Boolean) && reviewMode;
    const capturedCount = photos.filter(Boolean).length;
    cameraCount.textContent = complete ? '05/05' : `${String(cameraIndex + 1).padStart(2, '0')}/05`;
    cameraRemaining.textContent = complete
      ? '5 photos captured'
      : capturedCount === 5 ? 'Retaking this angle' : `${5 - capturedCount} photos remaining`;
    cameraInstruction.textContent = complete ? 'Your photos are ready' : steps[cameraIndex];
    faceGuide.dataset.step = String(cameraIndex);
    faceGuide.hidden = complete;
    cameraOverlay.hidden = complete;
    cameraResults.hidden = !complete;
    cameraResults.replaceChildren();
    cameraStart.hidden = complete || Boolean(cameraStream) || cameraStartRequested;
    cameraTake.hidden = complete || !cameraStartRequested && !cameraStream;
    cameraDone.hidden = !complete;
    if (complete) {
      cameraVideo.hidden = true;
      cameraWaiting.hidden = true;
      photos.forEach((dataUrl, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'camera-result';
        button.dataset.retakeIndex = String(index);
        button.setAttribute('aria-label', `Preview photo ${index + 1}; tap to retake`);
        const image = document.createElement('img');
        image.src = dataUrl;
        image.alt = `Captured facial angle ${index + 1}`;
        button.append(image);
        cameraResults.append(button);
      });
    } else if (cameraStream) {
      cameraVideo.hidden = false;
      cameraWaiting.hidden = true;
    }
    cameraSkip.hidden = false;
  }

  async function requestCamera() {
    if (cameraStream) return true;
    cameraStart.hidden = true;
    cameraTake.hidden = false;
    cameraTake.disabled = true;
    cameraTake.textContent = 'OPENING CAMERA…';
    cameraWaiting.hidden = false;
    cameraLoading.hidden = false;
    cameraError.hidden = true;
    const requestId = ++requestSequence;
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraWaiting.hidden = true;
      cameraLoading.hidden = true;
      cameraTake.disabled = false;
      cameraTake.innerHTML = 'TRY AGAIN <span aria-hidden="true">→</span>';
      cameraError.textContent = 'Camera access is not available in this browser. You can retry or skip this optional step.';
      cameraError.hidden = false;
      return false;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1440 } }
      });
      if (requestId !== requestSequence || !document.body.isConnected) {
        stream.getTracks().forEach(track => track.stop());
        return false;
      }
      cameraStream = stream;
      cameraVideo.srcObject = stream;
      cameraVideo.hidden = false;
      await cameraVideo.play();
      cameraWaiting.hidden = true;
      cameraLoading.hidden = true;
      cameraTake.disabled = false;
      cameraTake.innerHTML = 'TAKE PHOTO <span aria-hidden="true">→</span>';
      cameraError.hidden = true;
      render();
      return true;
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      if (requestId !== requestSequence) return false;
      cameraWaiting.hidden = true;
      cameraLoading.hidden = true;
      cameraVideo.hidden = true;
      cameraTake.disabled = false;
      cameraTake.innerHTML = 'TRY AGAIN <span aria-hidden="true">→</span>';
      cameraError.textContent = error?.name === 'NotAllowedError'
        ? 'Camera permission was not granted. Allow camera access in your browser settings, then retry or skip.'
        : 'No usable camera was found. Check your camera connection, then retry or skip.';
      cameraError.hidden = false;
      return false;
    }
  }

  function capturePhoto() {
    if (!cameraStream) {
      void requestCamera();
      return;
    }
    const width = cameraVideo.videoWidth;
    const height = cameraVideo.videoHeight;
    if (!width || !height) {
      cameraError.textContent = 'The live preview is not ready yet. Please try again.';
      cameraError.hidden = false;
      return;
    }
    try {
      const scale = Math.min(1, 900 / Math.max(width, height));
      const outputWidth = Math.round(width * scale);
      const outputHeight = Math.round(height * scale);
      cameraCanvas.width = outputWidth;
      cameraCanvas.height = outputHeight;
      const context = cameraCanvas.getContext('2d');
      context.translate(outputWidth, 0);
      context.scale(-1, 1);
      context.drawImage(cameraVideo, 0, 0, outputWidth, outputHeight);
      photos[cameraIndex] = cameraCanvas.toDataURL('image/jpeg', .82);
      saveSession();
      const next = photos.findIndex(photo => !photo);
      if (next < 0) {
        reviewMode = true;
        stopCamera();
      } else {
        cameraIndex = next;
      }
      cameraError.hidden = true;
      render();
    } catch {
      cameraError.textContent = 'This photo could not be captured in the current session. Please try again.';
      cameraError.hidden = false;
    }
  }

  function returnUrl() {
    let target;
    try { target = new URL(snapshot?.returnUrl || '/index.html#booking', location.origin); }
    catch { target = new URL('/index.html#booking', location.origin); }
    if (target.origin !== location.origin || target.pathname.endsWith('/facial-analysis.html')) target = new URL('/index.html#booking', location.origin);
    target.searchParams.set('camera-return', '1');
    target.hash = 'booking';
    return target.href;
  }

  function finish({ outcome = false } = {}) {
    try { saveSession({ outcome }); }
    catch {
      cameraError.textContent = 'This browser could not preserve the current session. You can still return to the form.';
      cameraError.hidden = false;
    }
    stopCamera();
    location.assign(returnUrl());
  }

  cameraStart.addEventListener('click', () => { cameraStartRequested = true; void requestCamera(); });
  cameraTake.addEventListener('click', capturePhoto);
  cameraDone.addEventListener('click', () => finish());
  cameraSkip.addEventListener('click', () => finish({ outcome: true }));
  $('[data-camera-back]').addEventListener('click', () => finish());
  cameraResults.addEventListener('click', event => {
    const button = event.target.closest('[data-retake-index]');
    if (!button) return;
    cameraIndex = Number(button.dataset.retakeIndex);
    reviewMode = false;
    stopCamera();
    cameraStartRequested = false;
    cameraError.hidden = true;
    render();
  });
  window.addEventListener('pagehide', stopCamera, { once: true });
  window.addEventListener('beforeunload', stopCamera, { once: true });

  render();
  if (cameraStartRequested && !reviewMode) void requestCamera();
})();
