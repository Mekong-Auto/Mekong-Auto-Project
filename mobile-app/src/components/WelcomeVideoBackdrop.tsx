// src/components/WelcomeVideoBackdrop.tsx
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Image as RNImage, Platform, StyleSheet, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { Image, type ImageSource } from 'expo-image';
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const MIN_VALID_VIDEO_BYTES = 64 * 1024;
const noopSubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => Platform.OS !== 'web';

const resolvedLocalVideoCache = new Map<string, string>();
const inFlightVideoDownloads = new Map<string, Promise<string | null>>();

export function buildWelcomeVideoCacheFilename(uri: string): string {
  let hash = 2166136261;
  for (let i = 0; i < uri.length; i += 1) {
    hash ^= uri.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `welcome-ambient-${(hash >>> 0).toString(16)}.mp4`;
}

function extractRawVideoUri(source: VideoSource): string | null {
  if (typeof source === 'number') {
    return RNImage.resolveAssetSource?.(source)?.uri ?? null;
  }
  if (typeof source === 'string') return source;
  if (source && typeof source === 'object') {
    if (typeof source.uri === 'string' && source.uri) return source.uri;
    if (typeof source.assetId === 'number') {
      return RNImage.resolveAssetSource?.(source.assetId)?.uri ?? null;
    }
  }
  return null;
}

function readExistingLocalVideoUri(rawUri: string): string | null {
  if (Platform.OS === 'web') return rawUri;
  if (!/^https?:\/\//i.test(rawUri)) return rawUri;

  const fromMem = resolvedLocalVideoCache.get(rawUri);
  if (fromMem) return fromMem;

  try {
    const cacheFile = new File(Paths.cache, buildWelcomeVideoCacheFilename(rawUri));
    if (cacheFile.exists && cacheFile.size >= MIN_VALID_VIDEO_BYTES) {
      resolvedLocalVideoCache.set(rawUri, cacheFile.uri);
      return cacheFile.uri;
    }
  } catch {
    // Cache inspection failed; fall back to download.
  }
  return null;
}

export async function ensureLocalWelcomeVideoUri(
  rawUri: string,
  forceRedownload = false,
): Promise<string | null> {
  if (Platform.OS === 'web') return rawUri;
  if (!/^https?:\/\//i.test(rawUri)) return rawUri;

  if (!forceRedownload) {
    const existing = readExistingLocalVideoUri(rawUri);
    if (existing) return existing;
  } else {
    resolvedLocalVideoCache.delete(rawUri);
    try {
      const stale = new File(Paths.cache, buildWelcomeVideoCacheFilename(rawUri));
      if (stale.exists) stale.delete();
    } catch {
      // Non-fatal cleanup error.
    }
  }

  const existingTask = inFlightVideoDownloads.get(rawUri);
  if (existingTask) return existingTask;

  const task = (async (): Promise<string | null> => {
    try {
      const target = new File(Paths.cache, buildWelcomeVideoCacheFilename(rawUri));
      const downloaded = await File.downloadFileAsync(rawUri, target, { idempotent: true });
      if (downloaded.exists && downloaded.size >= MIN_VALID_VIDEO_BYTES) {
        resolvedLocalVideoCache.set(rawUri, downloaded.uri);
        return downloaded.uri;
      }
      return null;
    } catch {
      return null;
    }
  })().finally(() => {
    if (inFlightVideoDownloads.get(rawUri) === task) {
      inFlightVideoDownloads.delete(rawUri);
    }
  });

  inFlightVideoDownloads.set(rawUri, task);
  return task;
}

interface WelcomeAmbientVideoPlayerProps {
  source: VideoSource;
  playbackRate: number;
  onReady: () => void;
  onPlaybackError?: () => void;
}

/**
 * Isolated expo-video player so native hooks only mount on client once a local/cached
 * video source is resolved and system Reduce Motion is off. Uses textureView on Android
 * so our SVG veil and Liquid Glass slider composite cleanly above the video.
 */
function WelcomeAmbientVideoPlayer({
  source,
  playbackRate,
  onReady,
  onPlaybackError,
}: WelcomeAmbientVideoPlayerProps) {
  const revealedRef = useRef(false);
  const mountedRef = useRef(true);
  const resumeAttemptsRef = useRef(0);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revealOnce = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    onReady();
  }, [onReady]);

  const player = useVideoPlayer(
    source,
    (instance) => {
      instance.loop = true;
      instance.muted = true;
      instance.volume = 0;
      instance.playbackRate = playbackRate;
      instance.audioMixingMode = 'mixWithOthers';
      instance.keepScreenOnWhilePlaying = false;
      instance.staysActiveInBackground = false;
      instance.showNowPlayingNotification = false;
      instance.play();
    },
  );

  const ensurePlaying = useCallback(() => {
    if (!mountedRef.current) return;
    try {
      if (!player.playing) {
        player.play();
      }
    } catch {
      // Player may already be released on unmount
    }
  }, [player]);

  useEffect(() => {
    mountedRef.current = true;
    resumeAttemptsRef.current = 0;

    if (player.status === 'readyToPlay') {
      ensurePlaying();
      revealOnce();
    }

    const statusSub = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay') {
        resumeAttemptsRef.current = 0;
        ensurePlaying();
        revealOnce();
      } else if (status === 'error') {
        onPlaybackError?.();
      }
    });

    const playingSub = player.addListener('playingChange', ({ isPlaying }) => {
      if (isPlaying) {
        resumeAttemptsRef.current = 0;
        revealOnce();
        return;
      }
      // Recover if iOS AVPlayer paused unexpectedly (e.g. after AVAudioSession update
      // from expo-audio, Face ID sheet, or initial async item attachment).
      if (
        mountedRef.current &&
        player.status === 'readyToPlay' &&
        (AppState.currentState ?? 'active') === 'active' &&
        resumeAttemptsRef.current < 3
      ) {
        resumeAttemptsRef.current += 1;
        if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = setTimeout(() => {
          resumeTimerRef.current = null;
          ensurePlaying();
        }, 120);
      }
    });

    const endSub = player.addListener('playToEnd', () => {
      if (!mountedRef.current) return;
      try {
        player.replay();
      } catch {
        ensurePlaying();
      }
    });

    // VideoManager.onAppBackgrounded() pauses AVPlayer on iOS without auto-resuming on foreground.
    const appStateSub =
      Platform.OS !== 'web' && typeof AppState?.addEventListener === 'function'
        ? AppState.addEventListener('change', (nextState) => {
            if (nextState === 'active') {
              resumeAttemptsRef.current = 0;
              ensurePlaying();
            }
          })
        : null;

    return () => {
      mountedRef.current = false;
      if (resumeTimerRef.current) {
        clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      statusSub.remove();
      playingSub.remove();
      endSub.remove();
      appStateSub?.remove();
      try {
        player.pause();
      } catch {
        // Player may already be released on unmount
      }
    };
  }, [ensurePlaying, onPlaybackError, player, revealOnce]);

  const handleFirstFrame = useCallback(() => {
    ensurePlaying();
    revealOnce();
  }, [ensurePlaying, revealOnce]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      surfaceType="textureView"
      nativeControls={false}
      useExoShutter={false}
      allowsPictureInPicture={false}
      allowsVideoFrameAnalysis={false}
      startsPictureInPictureAutomatically={false}
      fullscreenOptions={{ enable: false }}
      playsInline
      pointerEvents="none"
      onFirstFrameRender={handleFirstFrame}
    />
  );
}

class WelcomeVideoErrorBoundary extends React.Component<
  { children: React.ReactNode; onError?: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(): void {
    this.props.onError?.();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export interface WelcomeVideoBackdropProps {
  posterSource: ImageSource;
  videoSource?: VideoSource | null;
  playbackRate?: number;
  reducedMotion: boolean;
}

/**
 * Mẫu B — Dark Cinematic Glass ("Kính tối") Welcome Backdrop for Mekong Auto 3S:
 * 1. Instant poster frame rendered immediately (0ms black flash) with subtle Ken Burns drift
 *    when static or loading.
 * 2. Real muted ambient video (`expo-video`) downloaded once to local cache (`file://`) so iOS
 *    AVPlayer never stalls streaming 4.6MB over Metro HTTP, with auto-resume on ready/foreground.
 * 3. Two-zone Deep Peacock Dark Glass veil guarantees >12:1 legibility for the white
 *    MekongAuto brand bar, headline, and Liquid Glass "Trượt để bắt đầu" track.
 */
export function WelcomeVideoBackdrop({
  posterSource,
  videoSource = null,
  playbackRate = 0.85,
  reducedMotion,
}: WelcomeVideoBackdropProps) {
  const isClient = useSyncExternalStore(noopSubscribe, getClientSnapshot, getServerSnapshot);
  const stageOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const driftScale = useSharedValue(1);
  const videoOpacity = useSharedValue(0);
  const [videoReady, setVideoReady] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const canPlayVideo = Boolean(videoSource) && !reducedMotion && isClient;

  const rawUri = canPlayVideo && videoSource ? extractRawVideoUri(videoSource) : null;
  const syncLocalUri =
    canPlayVideo && rawUri && retryCount === 0 ? readExistingLocalVideoUri(rawUri) : null;
  const [downloadedEntry, setDownloadedEntry] = useState<{
    rawUri: string;
    retryCount: number;
    source: VideoSource;
  } | null>(null);

  useEffect(() => {
    if (!canPlayVideo || !rawUri || Platform.OS === 'web') return;
    const forceRedownload = retryCount > 0;
    if (!forceRedownload && syncLocalUri) return;

    let cancelled = false;
    void ensureLocalWelcomeVideoUri(rawUri, forceRedownload).then((localUri) => {
      if (cancelled) return;
      setDownloadedEntry({
        rawUri,
        retryCount,
        source: localUri ? { uri: localUri } : { uri: rawUri, useCaching: true },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [canPlayVideo, rawUri, retryCount, syncLocalUri]);

  const isRemoteHttpUri = Boolean(rawUri && /^https?:\/\//i.test(rawUri));
  const resolvedSource: VideoSource | null = !canPlayVideo || !videoSource
    ? null
    : Platform.OS === 'web'
    ? videoSource
    : !rawUri || !isRemoteHttpUri
    ? videoSource
    : syncLocalUri
    ? { uri: syncLocalUri }
    : downloadedEntry &&
      downloadedEntry.rawUri === rawUri &&
      downloadedEntry.retryCount === retryCount
    ? downloadedEntry.source
    : null;

  useEffect(() => {
    if (reducedMotion) {
      stageOpacity.set(1);
      driftScale.set(1);
      videoOpacity.set(0);
      return;
    }
    stageOpacity.set(0);
    stageOpacity.set(withTiming(1, { duration: 420, easing: EASE_OUT }));

    if (canPlayVideo && videoReady) {
      driftScale.set(1);
      return;
    }

    driftScale.set(
      withRepeat(
        withSequence(
          withTiming(1.035, { duration: 7500, easing: Easing.inOut(Easing.sin) }),
          withTiming(1, { duration: 7500, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    );
  }, [canPlayVideo, driftScale, reducedMotion, stageOpacity, videoOpacity, videoReady]);

  const handleVideoReady = useCallback(() => {
    setVideoReady(true);
    videoOpacity.set(withTiming(1, { duration: 360, easing: EASE_OUT }));
  }, [videoOpacity]);

  const handlePlaybackError = useCallback(() => {
    setVideoReady(false);
    videoOpacity.set(0);
    setRetryCount((prev) => (prev < 1 ? prev + 1 : prev));
  }, [videoOpacity]);

  const posterMotionStyle = useAnimatedStyle(() => ({
    opacity: stageOpacity.get(),
    transform: [{ scale: driftScale.get() }],
  }));

  const videoFadeStyle = useAnimatedStyle(() => ({
    opacity: videoOpacity.get(),
  }));

  return (
    <View style={styles.backdropWrap} pointerEvents="none">
      {/* Instant poster frame — prevents any black frame while video initializes */}
      <Animated.View style={[styles.mediaLayer, posterMotionStyle]}>
        <Image
          source={posterSource}
          style={styles.posterImg}
          contentFit="cover"
          contentPosition="center"
          priority="high"
          accessible={false}
        />
      </Animated.View>

      {/* Real ambient video crossfading smoothly over poster on first rendered frame */}
      {canPlayVideo && resolvedSource ? (
        <WelcomeVideoErrorBoundary>
          <Animated.View style={[styles.mediaLayer, videoFadeStyle]}>
            <WelcomeAmbientVideoPlayer
              key={`welcome-video-${retryCount}`}
              source={resolvedSource}
              playbackRate={playbackRate}
              onReady={handleVideoReady}
              onPlaybackError={handlePlaybackError}
            />
          </Animated.View>
        </WelcomeVideoErrorBoundary>
      ) : null}

      {/* Kiểu phủ Kính tối (Dark Cinematic Glass) — preserves clear center showcase + >12:1 text contrast */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="welcomeDarkGlassVeil" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#042025" stopOpacity="0.88" />
              <Stop offset="24%" stopColor="#04272D" stopOpacity="0.60" />
              <Stop offset="44%" stopColor="#04272D" stopOpacity="0.10" />
              <Stop offset="64%" stopColor="#04272D" stopOpacity="0.14" />
              <Stop offset="84%" stopColor="#042227" stopOpacity="0.80" />
              <Stop offset="100%" stopColor="#03191D" stopOpacity="0.95" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="390" height="844" fill="url(#welcomeDarkGlassVeil)" />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdropWrap: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#042025',
    overflow: 'hidden',
  },
  mediaLayer: {
    ...StyleSheet.absoluteFill,
  },
  posterImg: {
    width: '100%',
    height: '100%',
  },
});
