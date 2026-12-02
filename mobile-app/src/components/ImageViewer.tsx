import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  GestureResponderEvent,
  Modal,
  PanResponder,
  PanResponderGestureState,
  PanResponderInstance,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

const nativeAnimations = Platform.OS !== 'web';

export interface ImageViewerProps {
  visible: boolean;
  images: string[];
  initialIndex?: number;
  title?: string;
  cachePolicy?: 'memory' | 'none';
  onClose: () => void;
}

interface TouchPoint {
  pageX: number;
  pageY: number;
}

function getDistance(touches: readonly TouchPoint[]): number {
  if (touches.length < 2) return 0;
  return Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
}

export function ImageViewer({
  visible,
  images,
  initialIndex = 0,
  title = 'Chi tiết hình ảnh kiểm định',
  cachePolicy = 'memory',
  onClose,
}: ImageViewerProps) {
  if (!visible || images.length === 0) return null;

  const startIndex = Math.min(Math.max(initialIndex, 0), images.length - 1);
  return (
    <ImageViewerModal
      key={String(startIndex) + ':' + images.length}
      images={images}
      initialIndex={startIndex}
      title={title}
      cachePolicy={cachePolicy}
      onClose={onClose}
    />
  );
}

function ImageViewerModal({ images, initialIndex, title, onClose, cachePolicy }: Required<Omit<ImageViewerProps, 'visible'>>) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isZoomed, setIsZoomed] = useState(false);

  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [translateX] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(0));
  const [backdropOpacity] = useState(() => new Animated.Value(1));
  const currentScale = useRef(1);
  const panPosition = useRef({ x: 0, y: 0 });
  const responder = useRef<PanResponderInstance['panHandlers'] | null>(null);
  const gesture = useRef({
    pinchDistance: 0,
    pinchScale: 1,
    didPinch: false,
    startedAt: 0,
    lastTapAt: 0,
    origin: { x: 0, y: 0 },
  });

  const resetTransform = useCallback((animated: boolean) => {
    currentScale.current = 1;
    panPosition.current = { x: 0, y: 0 };
    setIsZoomed(false);
    if (animated) {
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: nativeAnimations }),
        Animated.spring(translateX, { toValue: 0, useNativeDriver: nativeAnimations }),
        Animated.spring(translateY, { toValue: 0, useNativeDriver: nativeAnimations }),
        Animated.timing(backdropOpacity, { toValue: 1, duration: 150, useNativeDriver: nativeAnimations }),
      ]).start();
    } else {
      scaleAnim.setValue(1);
      translateX.setValue(0);
      translateY.setValue(0);
      backdropOpacity.setValue(1);
    }
  }, [backdropOpacity, scaleAnim, translateX, translateY]);

  const toggleZoom = useCallback(() => {
    gesture.current.lastTapAt = 0;
    if (currentScale.current > 1.05) {
      resetTransform(true);
      return;
    }

    currentScale.current = 2.4;
    setIsZoomed(true);
    Animated.spring(scaleAnim, {
      toValue: 2.4,
      damping: 16,
      stiffness: 200,
      useNativeDriver: nativeAnimations,
    }).start();
  }, [resetTransform, scaleAnim]);

  useLayoutEffect(() => {
    responder.current = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, state) => Math.abs(state.dx) > 4 || Math.abs(state.dy) > 4,

      onPanResponderGrant: (event: GestureResponderEvent) => {
        const touches = event.nativeEvent.touches;
        gesture.current = {
          ...gesture.current,
          pinchDistance: getDistance(touches),
          pinchScale: currentScale.current,
          didPinch: touches.length >= 2,
          startedAt: Date.now(),
          origin: panPosition.current,
        };
      },

      onPanResponderMove: (event: GestureResponderEvent, state: PanResponderGestureState) => {
        const touches = event.nativeEvent.touches;
        const tracking = gesture.current;
        if (touches.length >= 2) {
          tracking.didPinch = true;
          tracking.lastTapAt = 0;
          const distance = getDistance(touches);
          if (!tracking.pinchDistance) {
            tracking.pinchDistance = distance;
            tracking.pinchScale = currentScale.current;
            return;
          }
          const nextScale = Math.min(Math.max(distance / tracking.pinchDistance * tracking.pinchScale, 1), 3.5);
          currentScale.current = nextScale;
          scaleAnim.setValue(nextScale);
          setIsZoomed(nextScale > 1.05);
          return;
        }
        if (tracking.didPinch) return;

        if (currentScale.current > 1.05) {
          const x = tracking.origin.x + state.dx;
          const y = tracking.origin.y + state.dy;
          panPosition.current = { x, y };
          translateX.setValue(x);
          translateY.setValue(y);
        } else {
          translateY.setValue(state.dy);
          const progress = Math.min(Math.abs(state.dy) / 260, 1);
          backdropOpacity.setValue(1 - progress * 0.55);
        }
      },

      onPanResponderRelease: (_, state) => {
        const tracking = gesture.current;
        if (tracking.didPinch) {
          tracking.lastTapAt = 0;
          if (currentScale.current <= 1.05) resetTransform(true);
          return;
        }

        const horizontal = Math.abs(state.dx);
        const vertical = Math.abs(state.dy);
        const now = Date.now();
        if (horizontal <= 4 && vertical <= 4 && now - tracking.startedAt < 280) {
          if (tracking.lastTapAt && now - tracking.lastTapAt < 280) toggleZoom();
          else tracking.lastTapAt = now;
          return;
        }
        tracking.lastTapAt = 0;
        if (currentScale.current > 1.05) return;
        if (vertical > horizontal && (vertical > 110 || Math.abs(state.vy) > 1.1)) onClose();
        else resetTransform(true);
      },

      onPanResponderTerminate: () => {
        gesture.current.lastTapAt = 0;
        if (currentScale.current <= 1.05) resetTransform(true);
      },
    }).panHandlers;
    return () => { responder.current = null; };
  }, [backdropOpacity, onClose, resetTransform, scaleAnim, toggleZoom, translateX, translateY]);

  const handleSelectIndex = (nextIndex: number) => {
    gesture.current.lastTapAt = 0;
    resetTransform(false);
    setCurrentIndex(nextIndex);
  };

  const activeUri = images[currentIndex] ?? images[0];

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar barStyle="light-content" />
      <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
        <SafeAreaView style={styles.safeArea}>
          {/* Thanh công cụ phía trên */}
          <View style={styles.topBar}>
            <View style={styles.titleWrap}>
              <Text style={styles.topTitle} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.topSub}>
                Ảnh {currentIndex + 1} / {images.length} • Chạm đúp để phóng to, vuốt xuống để đóng
              </Text>
            </View>

            <View style={styles.topActions}>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={toggleZoom}
                accessibilityRole="button"
                accessibilityLabel={isZoomed ? 'Thu nhỏ ảnh' : 'Phóng to ảnh'}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={isZoomed ? 'contract-outline' : 'expand-outline'}
                  size={20}
                  color={COLORS.white}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.iconBtn, styles.closeBtn]}
                onPress={onClose}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Đóng trình xem ảnh"
              >
                <Ionicons name="close" size={22} color={COLORS.white} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Vùng hiển thị ảnh tương tác */}
          <View
            style={styles.canvasArea}
            onStartShouldSetResponder={(event) => responder.current?.onStartShouldSetResponder?.(event) ?? false}
            onStartShouldSetResponderCapture={(event) => responder.current?.onStartShouldSetResponderCapture?.(event) ?? false}
            onMoveShouldSetResponder={(event) => responder.current?.onMoveShouldSetResponder?.(event) ?? false}
            onMoveShouldSetResponderCapture={(event) => responder.current?.onMoveShouldSetResponderCapture?.(event) ?? false}
            onResponderGrant={(event) => responder.current?.onResponderGrant?.(event)}
            onResponderReject={(event) => responder.current?.onResponderReject?.(event)}
            onResponderStart={(event) => responder.current?.onResponderStart?.(event)}
            onResponderMove={(event) => responder.current?.onResponderMove?.(event)}
            onResponderEnd={(event) => responder.current?.onResponderEnd?.(event)}
            onResponderRelease={(event) => responder.current?.onResponderRelease?.(event)}
            onResponderTerminate={(event) => responder.current?.onResponderTerminate?.(event)}
            onResponderTerminationRequest={(event) => responder.current?.onResponderTerminationRequest?.(event) ?? true}
          >
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  transform: [
                    { translateX },
                    { translateY },
                    { scale: scaleAnim },
                  ],
                },
              ]}
            >
              <ViewerPhoto key={activeUri} uri={activeUri} index={currentIndex} cachePolicy={cachePolicy} />
            </Animated.View>
          </View>

          {/* Thanh điều hướng nhiều ảnh (nếu có > 1 ảnh) */}
          {images.length > 1 && (
            <View style={styles.bottomBar}>
              <TouchableOpacity
                style={[
                  styles.navBtn,
                  currentIndex === 0 && styles.navBtnDisabled,
                ]}
                disabled={currentIndex === 0}
                onPress={() => handleSelectIndex(currentIndex - 1)}
              >
                <Ionicons name="chevron-back" size={18} color={COLORS.white} />
                <Text style={styles.navBtnText}>Ảnh trước</Text>
              </TouchableOpacity>

              <View style={styles.dotsRow}>
                {images.map((_, idx) => (
                  <View
                    key={`dot-${idx}`}
                    style={[
                      styles.dot,
                      idx === currentIndex && styles.dotActive,
                    ]}
                  />
                ))}
              </View>

              <TouchableOpacity
                style={[
                  styles.navBtn,
                  currentIndex === images.length - 1 && styles.navBtnDisabled,
                ]}
                disabled={currentIndex === images.length - 1}
                onPress={() => handleSelectIndex(currentIndex + 1)}
              >
                <Text style={styles.navBtnText}>Ảnh tiếp</Text>
                <Ionicons name="chevron-forward" size={18} color={COLORS.white} />
              </TouchableOpacity>
            </View>
          )}
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}

function ViewerPhoto({ uri, index, cachePolicy }: { uri: string; index: number; cachePolicy: 'memory' | 'none' }) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');

  return (
    <View style={styles.photo}>
      <Image
        style={StyleSheet.absoluteFill}
        source={uri}
        contentFit="contain"
        cachePolicy={cachePolicy}
        alt={`Ảnh ${index + 1}`}
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('failed')}
      />
      {status === 'loading' && <ActivityIndicator color={COLORS.white} accessibilityLabel="Đang tải ảnh" />}
      {status === 'failed' && (
        <Text accessibilityRole="alert" style={styles.photoError}>
          Không tải được ảnh. Kiểm tra kết nối rồi mở lại ảnh.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000000',
  },
  safeArea: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.md,
    backgroundColor: 'rgba(10,12,16,0.72)',
    zIndex: 10,
  },
  titleWrap: {
    flex: 1,
    marginRight: SPACING.md,
  },
  topTitle: {
    fontFamily: FONTS.extraBold,
    color: COLORS.white,
    fontSize: 16,
    letterSpacing: -0.2,
  },
  topSub: {
    fontFamily: FONTS.regular,
    color: 'rgba(255,255,255,0.77)',
    fontSize: 13,
    marginTop: 2,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtn: {
    backgroundColor: 'rgba(239,68,68,0.85)',
    borderColor: 'transparent',
  },
  canvasArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  photo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoError: {
    padding: SPACING.xl,
    color: COLORS.white,
    fontFamily: FONTS.medium,
    fontSize: 14,
    textAlign: 'center',
  },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    backgroundColor: 'rgba(10,12,16,0.72)',
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14,
    minHeight: 48,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  navBtnDisabled: {
    opacity: 0.35,
  },
  navBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 13,
  },
  dotsRow: {
    flexDirection: 'row',
    flexShrink: 1,
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  dotActive: {
    width: 18,
    backgroundColor: COLORS.brand300,
  },
});
