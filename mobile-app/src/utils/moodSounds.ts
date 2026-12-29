// src/utils/moodSounds.ts
import {
  createAudioPlayer,
  setAudioModeAsync,
  setIsAudioActiveAsync,
  type AudioPlayer,
  type AudioSource,
  type AudioStatus,
} from 'expo-audio';
import { AppState, Platform } from 'react-native';
import {
  getStaffPreferencesSnapshot,
  type ThemeMode,
} from '../services/staffPreferences';
import { hapticLight, hapticMedium, hapticSelection } from './haptics';

type NativeSoundKey = ThemeMode | 'tickOn' | 'tickOff';

const NATIVE_SOUND_SOURCES: Record<NativeSoundKey, AudioSource> = {
  day: require('../../assets/sounds/mood-day.wav') as AudioSource,
  dusk: require('../../assets/sounds/mood-dusk.wav') as AudioSource,
  night: require('../../assets/sounds/mood-night.wav') as AudioSource,
  tickOn: require('../../assets/sounds/switch-on.wav') as AudioSource,
  tickOff: require('../../assets/sounds/switch-off.wav') as AudioSource,
};

const MOOD_KEYS: readonly ThemeMode[] = ['day', 'dusk', 'night'];
const PLAYER_READY_TIMEOUT_MS = 2500;
const IOS_PRIME_DURATION_MS = 60;

let audioModePromise: Promise<void> | null = null;
let audioSessionStale = true;
let appStateSubscribed = false;
let lastAppState: string = AppState?.currentState ?? 'active';

const nativePlayers = new Map<NativeSoundKey, AudioPlayer>();
const primedPlayers = new Set<NativeSoundKey>();
const primePromises = new Map<NativeSoundKey, Promise<boolean>>();
let latestMoodRequestId = 0;

function ensureAppStateWatcher(): void {
  if (Platform.OS === 'web' || appStateSubscribed) return;
  if (typeof AppState?.addEventListener !== 'function') return;
  appStateSubscribed = true;
  AppState.addEventListener('change', (nextState) => {
    const prev = lastAppState;
    lastAppState = nextState;
    // After returning from background (or system sheets/video/camera), iOS/Android
    // can deactivate or change AVAudioSession — mark stale so next sound re-activates it.
    if (prev !== 'active' && nextState === 'active') {
      audioSessionStale = true;
      audioModePromise = null;
    }
  });
}

function ensureNativeAudioMode(forceRefresh = false): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  ensureAppStateWatcher();
  if (forceRefresh || audioSessionStale || !audioModePromise) {
    audioSessionStale = false;
    const run = (async () => {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: false,
          interruptionMode: 'mixWithOthers',
        });
        // Synchronously activate AVAudioSession BEFORE player.play() so short 0.3–0.6s
        // chimes are never swallowed while expo-audio activates the session asynchronously.
        if (typeof setIsAudioActiveAsync === 'function') {
          await setIsAudioActiveAsync(true);
        }
      } catch {
        audioSessionStale = true;
        audioModePromise = null;
      }
    })();
    audioModePromise = run;
  }
  return audioModePromise;
}

function disposeNativePlayer(key: NativeSoundKey): void {
  const existing = nativePlayers.get(key);
  nativePlayers.delete(key);
  primedPlayers.delete(key);
  primePromises.delete(key);
  if (!existing) return;
  try {
    if (typeof existing.remove === 'function') {
      existing.remove();
    }
  } catch {
    // Player may already be released natively.
  }
}

function isPlayerUnhealthy(player: AudioPlayer): boolean {
  try {
    const status = player.currentStatus as Partial<AudioStatus> | undefined;
    if (!status) return false;
    return Boolean(status.error || status.mediaServicesDidReset);
  } catch {
    return true;
  }
}

function getOrCreateNativePlayer(key: NativeSoundKey): AudioPlayer | null {
  if (Platform.OS === 'web') return null;
  const existing = nativePlayers.get(key);
  if (existing) {
    if (!isPlayerUnhealthy(existing)) {
      return existing;
    }
    disposeNativePlayer(key);
  }
  try {
    // downloadFirst: true on iOS downloads the WAV to local file:// cache (crucial in Expo Go / Metro
    // so iOS AVPlayer never streams short 0.3–0.6s chimes over HTTP Range requests).
    // On Android, bundled raw resources play directly without blocking disk copies.
    const player = createAudioPlayer(NATIVE_SOUND_SOURCES[key], {
      downloadFirst: Platform.OS === 'ios',
      updateInterval: 1000,
      keepAudioSessionActive: Platform.OS === 'ios',
    });
    player.volume = 1.0;
    nativePlayers.set(key, player);
    return player;
  } catch {
    return null;
  }
}

function waitForPlayerReady(player: AudioPlayer): Promise<boolean> {
  if (typeof player.isLoaded !== 'boolean' || player.isLoaded) {
    return Promise.resolve(true);
  }
  if (typeof player.addListener !== 'function') {
    return Promise.resolve(true);
  }

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let subscription: { remove?: () => void } | null = null;
    const finish = (ready: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        subscription?.remove?.();
      } catch {
        // Ignore cleanup errors.
      }
      resolve(ready);
    };

    const timer = setTimeout(() => {
      finish(Boolean(player.isLoaded));
    }, PLAYER_READY_TIMEOUT_MS);

    try {
      subscription = player.addListener('playbackStatusUpdate', (status: AudioStatus) => {
        if (status?.error) {
          finish(false);
          return;
        }
        if (status?.isLoaded) {
          finish(true);
        }
      });
    } catch {
      finish(true);
      return;
    }

    // Re-check synchronously in case isLoaded flipped between initial check and addListener.
    if (player.isLoaded) {
      finish(true);
    }
  });
}

/**
 * On iOS, expo-audio wraps AVQueuePlayer and calls `playImmediately(atRate: 1.0)`.
 * The very first playback of a brand-new AVPlayerItem advances its timebase past short
 * 0.3–0.6s WAV clips while CoreAudio is still warming up the render pipeline, causing
 * tap #1 of every stop to be completely silent while tap #2+ plays cleanly.
 * Running a single 60ms muted prime + exact seekTo(0, 0, 0) per player warms CoreAudio
 * upfront so tap #1 plays with zero latency and full volume.
 */
function ensurePlayerPrimed(key: NativeSoundKey, player: AudioPlayer): Promise<boolean> {
  if (primedPlayers.has(key) && nativePlayers.get(key) === player) {
    return Promise.resolve(true);
  }
  const inFlight = primePromises.get(key);
  if (inFlight && nativePlayers.get(key) === player) {
    return inFlight;
  }

  const run = (async (): Promise<boolean> => {
    await ensureNativeAudioMode();
    const ready = await waitForPlayerReady(player);
    if (!ready || nativePlayers.get(key) !== player || isPlayerUnhealthy(player)) {
      return false;
    }

    if (Platform.OS === 'ios') {
      try {
        if ('muted' in player) player.muted = true;
        player.volume = 0;
        await player.seekTo(0, 0, 0).catch(() => {});
        player.play();
        await new Promise<void>((resolve) => {
          setTimeout(resolve, IOS_PRIME_DURATION_MS);
        });
        try {
          player.pause();
        } catch {
          // Ignore pause race after prime window.
        }
        await player.seekTo(0, 0, 0).catch(() => {});
      } catch {
        // Proceed with normal playback even if silent prime fails.
      } finally {
        if ('muted' in player) player.muted = false;
        player.volume = 1.0;
      }
    } else {
      await player.seekTo(0, 0, 0).catch(() => {});
    }

    if (nativePlayers.get(key) === player) {
      primedPlayers.add(key);
      return true;
    }
    return false;
  })().finally(() => {
    if (primePromises.get(key) === run) {
      primePromises.delete(key);
    }
  });

  primePromises.set(key, run);
  return run;
}

/**
 * Re-asserts the iOS/Android audio session (e.g. after Welcome expo-video, Camera scanner,
 * or returning from background). On iOS, also downloads local WAVs and silently primes all 3
 * mood chime players so tap #1 on every stop plays instantaneously. On Android, avoids eager
 * main-thread ExoPlayer/MediaSession bursts; players are created lazily on first tap.
 */
export function preloadMoodSounds(): void {
  if (Platform.OS === 'web') return;
  void ensureNativeAudioMode(true);
  if (Platform.OS !== 'ios') return;
  for (const key of MOOD_KEYS) {
    const player = getOrCreateNativePlayer(key);
    if (player) {
      void ensurePlayerPrimed(key, player);
    }
  }
}

export function stopAllMoodSounds(): void {
  if (Platform.OS === 'web') return;
  latestMoodRequestId += 1;
  for (const player of nativePlayers.values()) {
    try {
      if (player.playing) {
        player.pause();
      }
    } catch {
      // Non-fatal stop error.
    }
  }
}

async function playNativeSound(key: NativeSoundKey, isMoodChime: boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  const reqId = isMoodChime ? ++latestMoodRequestId : 0;
  try {
    await ensureNativeAudioMode(audioSessionStale);
    if (isMoodChime && reqId !== latestMoodRequestId) return;
    if (isMoodChime) {
      for (const other of MOOD_KEYS) {
        if (other === key) continue;
        // Do not interrupt another stop's silent background warm-up.
        if (primePromises.has(other)) continue;
        const otherPlayer = nativePlayers.get(other);
        if (otherPlayer?.playing) {
          try {
            otherPlayer.pause();
          } catch {
            // Non-fatal pause error.
          }
        }
      }
    }

    let player = getOrCreateNativePlayer(key);
    if (!player) return;

    let ready = await ensurePlayerPrimed(key, player);
    if (isMoodChime && reqId !== latestMoodRequestId) return;

    // If the cached player failed to load or lost its native pipeline, recreate once and retry.
    if (!ready || isPlayerUnhealthy(player)) {
      disposeNativePlayer(key);
      player = getOrCreateNativePlayer(key);
      if (!player) return;
      ready = await ensurePlayerPrimed(key, player);
      if (isMoodChime && reqId !== latestMoodRequestId) return;
      if (!ready) return;
    }

    if ('muted' in player && player.muted) {
      player.muted = false;
    }
    player.volume = 1.0;

    if (player.playing) {
      try {
        player.pause();
      } catch {
        // Ignore pause race before exact rewind.
      }
    }
    try {
      // Always seek with exact (0, 0) tolerances before play so iOS AVPlayer prerolls t=0
      // and never treats EOF or initial state as "close enough" to 0.
      await player.seekTo(0, 0, 0);
    } catch {
      // Proceed to play even if seekTo resolves after load.
    }
    if (isMoodChime && reqId !== latestMoodRequestId) return;
    player.play();
  } catch {
    // Non-fatal native playback error.
  }
}

interface WebAudioOscillator {
  type: 'sine' | 'triangle' | 'square' | 'sawtooth';
  frequency: {
    setValueAtTime: (value: number, time: number) => void;
    exponentialRampToValueAtTime: (value: number, time: number) => void;
  };
  connect: (node: unknown) => void;
  start: (when?: number) => void;
  stop: (when?: number) => void;
}

interface WebAudioGain {
  gain: {
    setValueAtTime: (value: number, time: number) => void;
    linearRampToValueAtTime: (value: number, time: number) => void;
    exponentialRampToValueAtTime: (value: number, time: number) => void;
  };
  connect: (node: unknown) => void;
}

interface WebAudioFilter {
  type: 'lowpass';
  frequency: {
    setValueAtTime: (value: number, time: number) => void;
  };
  connect: (node: unknown) => void;
}

interface WebAudioContextLike {
  currentTime: number;
  state: string;
  destination: unknown;
  resume: () => Promise<void> | void;
  createOscillator: () => WebAudioOscillator;
  createGain: () => WebAudioGain;
  createBiquadFilter: () => WebAudioFilter;
}

let sharedAudioCtx: WebAudioContextLike | null = null;

function getWebAudioContext(): WebAudioContextLike | null {
  if (Platform.OS !== 'web') return null;
  try {
    const scope = globalThis as unknown as {
      AudioContext?: new () => WebAudioContextLike;
      webkitAudioContext?: new () => WebAudioContextLike;
    };
    const Ctx = scope.AudioContext ?? scope.webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function runWithResumedWebAudio(fn: (ctx: WebAudioContextLike) => void): void {
  const ctx = getWebAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    try {
      const resumed = ctx.resume();
      if (resumed && typeof (resumed as Promise<void>).then === 'function') {
        void (resumed as Promise<void>)
          .then(() => {
            try {
              fn(ctx);
            } catch {
              // Non-fatal audio playback error.
            }
          })
          .catch(() => {});
        return;
      }
    } catch {
      return;
    }
  }
  try {
    fn(ctx);
  } catch {
    // Non-fatal audio playback error.
  }
}

function playTactileClick(
  ctx: WebAudioContextLike,
  t: number,
  freq = 1400,
  peakGain = 0.045,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.35, t + 0.022);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(peakGain, t + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.03);
}

function playVoice(
  ctx: WebAudioContextLike,
  t: number,
  freq: number,
  startOffset: number,
  duration: number,
  peakGain: number,
  type: 'sine' | 'triangle' = 'sine',
  cutoffHz?: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t + startOffset);
  gain.gain.setValueAtTime(0.0001, t + startOffset);
  gain.gain.linearRampToValueAtTime(peakGain, t + startOffset + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + startOffset + duration);

  if (cutoffHz) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, t + startOffset);
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }
  gain.connect(ctx.destination);
  osc.start(t + startOffset);
  osc.stop(t + startOffset + duration + 0.03);
}

/**
 * 3 distinct acoustic + tactile signatures for Day / Dusk / Night switches:
 *  - day   : bright ascending crystalline bell (C6 -> E6 -> G6 + C7 shimmer)
 *  - dusk  : warm mellow mid-register sunset chord bloom (F4 · A4 · C5 · E5)
 *  - night : deep velvety descending night chime (D4 -> A3 -> F#3 + D3 warmth + A5 glint)
 */
export function playMoodFeedback(mode: ThemeMode, forcePlay = false): void {
  if (!forcePlay && !getStaffPreferencesSnapshot().hapticAndSoundEnabled) return;

  if (Platform.OS !== 'web') {
    if (mode === 'day') hapticLight();
    else if (mode === 'dusk') hapticSelection();
    else hapticMedium();
    void playNativeSound(mode, true);
    return;
  }

  runWithResumedWebAudio((ctx) => {
    const t = ctx.currentTime;

    if (mode === 'day') {
      playTactileClick(ctx, t, 1850, 0.04);
      playVoice(ctx, t, 1046.5, 0.01, 0.24, 0.13, 'sine');
      playVoice(ctx, t, 1318.51, 0.08, 0.28, 0.13, 'sine');
      playVoice(ctx, t, 1567.98, 0.15, 0.42, 0.14, 'triangle');
      playVoice(ctx, t, 2093.0, 0.19, 0.34, 0.055, 'sine');
      return;
    }

    if (mode === 'dusk') {
      playTactileClick(ctx, t, 980, 0.045);
      playVoice(ctx, t, 349.23, 0.01, 0.56, 0.13, 'triangle', 1450);
      playVoice(ctx, t, 440.0, 0.055, 0.54, 0.11, 'sine', 1600);
      playVoice(ctx, t, 523.25, 0.105, 0.52, 0.1, 'triangle', 1750);
      playVoice(ctx, t, 659.25, 0.155, 0.48, 0.075, 'sine', 1900);
      return;
    }

    playTactileClick(ctx, t, 620, 0.04);
    playVoice(ctx, t, 293.66, 0.01, 0.36, 0.13, 'sine', 900);
    playVoice(ctx, t, 220.0, 0.11, 0.48, 0.14, 'sine', 780);
    playVoice(ctx, t, 185.0, 0.22, 0.62, 0.13, 'sine', 680);
    playVoice(ctx, t, 146.83, 0.22, 0.66, 0.075, 'triangle', 480);
    playVoice(ctx, t, 880.0, 0.3, 0.26, 0.025, 'sine');
  });
}

export function playSwitchTick(isOn: boolean, forcePlay = false): void {
  if (!forcePlay && !getStaffPreferencesSnapshot().hapticAndSoundEnabled) return;
  if (Platform.OS !== 'web') {
    hapticSelection();
    void playNativeSound(isOn ? 'tickOn' : 'tickOff', false);
    return;
  }
  runWithResumedWebAudio((ctx) => {
    playTactileClick(ctx, ctx.currentTime, isOn ? 1150 : 760, 0.055);
  });
}
