// src/components/WelcomeVideoBackdrop.tsx
import React, { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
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
const noopSubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => Platform.OS !== 'web';

interface WelcomeAmbientVideoPlayerProps {
  source: VideoSource;
  playbackRate: number;
  onReady: () => void;
}

/**
 * Isolated expo-video player so native hooks only mount on client when a video asset
 * exists and system Reduce Motion is off. Uses textureView on Android so our SVG veil
 * and Liquid Glass slider composite cleanly above the video without surface z-order issues.
 */
function WelcomeAmbientVideoPlayer({
  source,
  playbackRate,
  onReady,
}: WelcomeAmbientVideoPlayerProps) {
  const revealedRef = useRef(false);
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
    {
      // Keep 120Hz Android UI smooth instead of clamping display refresh rate to 30fps video
      videoChangeFrameRateStrategy: 'off',
    },
  );

  useEffect(() => {
    if (player.status === 'readyToPlay') {
      revealOnce();
    }
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay') {
        revealOnce();
      }
    });
    return () => {
      sub.remove();
      try {
        player.pause();
      } catch {
        // Player may already be released on unmount
      }
    };
  }, [player, revealOnce]);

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
      onFirstFrameRender={revealOnce}
    />
  );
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
 * 2. Real muted ambient video (`expo-video`) crossfades smoothly above the poster once the
 *    first frame renders, automatically disabled under system Reduce Motion.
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

  const canPlayVideo = Boolean(videoSource) && !reducedMotion && isClient;

  useEffect(() => {
    if (reducedMotion) {
      stageOpacity.set(1);
      driftScale.set(1);
      videoOpacity.set(0);
      return;
    }
    stageOpacity.set(0);
    stageOpacity.set(withTiming(1, { duration: 420, easing: EASE_OUT }));

    if (canPlayVideo) {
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
  }, [canPlayVideo, driftScale, reducedMotion, stageOpacity, videoOpacity]);

  const handleVideoReady = useCallback(() => {
    videoOpacity.set(withTiming(1, { duration: 420, easing: EASE_OUT }));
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
      {canPlayVideo && videoSource ? (
        <Animated.View style={[styles.mediaLayer, videoFadeStyle]}>
          <WelcomeAmbientVideoPlayer
            source={videoSource}
            playbackRate={playbackRate}
            onReady={handleVideoReady}
          />
        </Animated.View>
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
