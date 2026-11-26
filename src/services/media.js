/* ==========================================================================
   Service: Web Audio API, Browser Notifications & Screen Wake Lock
   ========================================================================== */

let audioCtx = null;
let beepIntervalId = null;
let wakeLockSentinel = null;

/**
 * Unlocks Web Audio API context on a user gesture.
 */
export function unlockAudio() {
  try {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  } catch {
    // Audio unavailable
  }
}

/**
 * Plays a single synthesized beep tone via Web Audio API.
 */
export function playSingleBeep() {
  try {
    if (!audioCtx) unlockAudio();
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.001, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.36);
  } catch {
    // Ignore audio errors
  }
}

/**
 * Starts the looping alarm beep.
 */
export function startRingingLoop() {
  stopRingingLoop();
  playSingleBeep();
  beepIntervalId = globalThis.setInterval(playSingleBeep, 900);
}

/**
 * Stops the looping alarm beep.
 */
export function stopRingingLoop() {
  if (beepIntervalId !== null) {
    globalThis.clearInterval(beepIntervalId);
    beepIntervalId = null;
  }
}

/**
 * Requests browser Notification permission safely.
 */
export function requestNotificationPermissionSafe() {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  } catch {
    // Ignore Notification errors
  }
}

/**
 * Shows a browser notification if permission is granted.
 * @param {string} title
 * @param {string} timeText
 */
export function showBrowserNotification(title, timeText) {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body: `الوقت: ${timeText}` });
    }
  } catch {
    // Ignore Notification errors
  }
}

/**
 * Requests or releases Screen Wake Lock depending on whether any alarm is armed.
 * @param {boolean} anyArmed
 */
export async function syncWakeLock(anyArmed) {
  try {
    if (typeof navigator === 'undefined' || !navigator.wakeLock) return;
    if (anyArmed && !wakeLockSentinel) {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
    } else if (!anyArmed && wakeLockSentinel) {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
    }
  } catch {
    // Wake Lock not supported or rejected
  }
}
