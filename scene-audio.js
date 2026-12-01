(() => {
  'use strict';

  const controls = document.querySelector('.controls');
  if (!controls) return;

  const audio = new Audio('./sarkimiz.mp3');
  audio.loop = true;
  audio.volume = 0.55;
  audio.preload = 'auto';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'music-toggle';
  btn.setAttribute('aria-pressed', 'false');
  btn.textContent = '♪ Müziği aç';
  controls.append(btn);

  let userMuted = false;

  function updateUI() {
    const playing = !audio.paused;
    btn.setAttribute('aria-pressed', String(playing));
    btn.textContent = playing ? '♪ Müzik açık' : '♪ Müziği aç';
  }

  function clearUnlock() {
    document.removeEventListener('pointerdown', unlock);
    document.removeEventListener('keydown', unlock);
  }

  function tryPlay() {
    if (userMuted || !audio.paused) return;
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        clearUnlock();
        updateUI();
      }).catch(updateUI);
    }
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    clearUnlock();
    if (audio.paused) {
      userMuted = false;
      audio.play().then(updateUI).catch(updateUI);
    } else {
      userMuted = true;
      audio.pause();
      updateUI();
    }
  });

  // Ignore pointerdown on the toggle button itself so it never races with click!
  function unlock(e) {
    if (e && e.target && (e.target === btn || btn.contains(e.target))) return;
    tryPlay();
  }

  tryPlay();
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', unlock, { passive: true });
  audio.addEventListener('play', updateUI);
  audio.addEventListener('pause', updateUI);
})();
