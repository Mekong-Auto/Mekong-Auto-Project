// src/utils/moodSounds.ts
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioSource,
} from 'expo-audio';
import { Platform } from 'react-native';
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

let audioModePromise: Promise<void> | null = null;
const nativePlayers = new Map<NativeSoundKey, AudioPlayer>();
const hasPlayedOnce = new Set<NativeSoundKey>();
let latestMoodRequestId = 0;

function ensureNativeAudioMode(): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  if (!audioModePromise) {
    audioModePromise = setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: 'mixWithOthers',
    }).catch(() => {
      // Allow retry if native session wasn't ready yet.
      audioModePromise = null;
    });
  }
  return audioModePromise;
}

function getOrCreateNativePlayer(key: NativeSoundKey): AudioPlayer | null {
  if (Platform.OS === 'web') return null;
  const existing = nativePlayers.get(key);
  if (existing) return existing;
  try {
    const player = createAudioPlayer(NATIVE_SOUND_SOURCES[key], {
      updateInterval: 1000,
      keepAudioSessionActive: true,
    });
    player.volume = 1.0;
    nativePlayers.set(key, player);
    return player;
  } catch {
    return null;
  }
}

/**
 * Warms up iOS/Android audio session and pre-loads the 3 celestial chime players
 * when the Settings sheet opens so the first toggle plays with zero latency.
 */
export function preloadMoodSounds(): void {
  if (Platform.OS === 'web') return;
  void ensureNativeAudioMode();
  for (const key of MOOD_KEYS) {
    getOrCreateNativePlayer(key);
  }
}

async function playNativeSound(key: NativeSoundKey, isMoodChime: boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  const reqId = isMoodChime ? ++latestMoodRequestId : 0;
  try {
    await ensureNativeAudioMode();
    if (isMoodChime && reqId !== latestMoodRequestId) return;
    if (isMoodChime) {
      for (const other of MOOD_KEYS) {
        if (other === key) continue;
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
    const player = getOrCreateNativePlayer(key);
    if (!player) return;
    player.volume = 1.0;
    if (player.playing) {
      try {
        player.pause();
      } catch {
        // Ignore pause race before exact rewind.
      }
    }
    if (hasPlayedOnce.has(key) || player.currentTime > 0) {
      try {
        // Explicit (0, 0) tolerances prevent iOS AVPlayer from treating EOF as "close enough" to 0.
        await player.seekTo(0, 0, 0);
      } catch {
        // Proceed to play even if seekTo resolves after load.
      }
    }
    if (isMoodChime && reqId !== latestMoodRequestId) return;
    hasPlayedOnce.add(key);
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
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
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

  try {
    const ctx = getWebAudioContext();
    if (!ctx) return;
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
  } catch {
    // Non-fatal audio playback error.
  }
}

export function playSwitchTick(isOn: boolean, forcePlay = false): void {
  if (!forcePlay && !getStaffPreferencesSnapshot().hapticAndSoundEnabled) return;
  if (Platform.OS !== 'web') {
    hapticSelection();
    void playNativeSound(isOn ? 'tickOn' : 'tickOff', false);
    return;
  }
  try {
    const ctx = getWebAudioContext();
    if (!ctx) return;
    playTactileClick(ctx, ctx.currentTime, isOn ? 1150 : 760, 0.055);
  } catch {
    // Non-fatal audio playback error.
  }
}
