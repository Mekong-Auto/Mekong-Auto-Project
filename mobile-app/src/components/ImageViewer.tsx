// src/components/ImageViewer.tsx
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  GestureResponderEvent,
  Modal,
  PanResponder,
  PanResponderGestureState,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface ImageViewerProps {
  visible: boolean;
  images: string[];
  initialIndex?: number;
  title?: string;
  onClose: () => void;
}

interface TouchPoint {
  pageX: number;
  pageY: number;
}

const getDistance = (touches: readonly TouchPoint[]): number => {
  if (touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.sqrt(dx * dx + dy * dy);
};

export const ImageViewer: React.FC<ImageViewerProps> = ({
  visible,
  images,
  initialIndex = 0,
  title = 'Chi tiết hình ảnh kiểm định',
  onClose,
}) => {
  const [currentIndex, setCurrentIndex] = useState<number>(initialIndex);
  const [isZoomed, setIsZoomed] = useState<boolean>(false);

  const scaleAnim = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const backdropOpacity = useRef(new Animated.Value(1)).current;

  const currentScaleRef = useRef<number>(1);
  const baseDistanceRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);
  const lastTapRef = useRef<number>(0);

  const resetTransform = (animated = true) => {
    currentScaleRef.current = 1;
    setIsZoomed(false);
    if (animated) {
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(1);
      translateX.setValue(0);
      translateY.setValue(0);
      backdropOpacity.setValue(1);
    }
  };

  useEffect(() => {
    if (visible) {
      const safeIdx = Math.min(Math.max(initialIndex, 0), Math.max(images.length - 1, 0));
      setCurrentIndex(safeIdx);
      resetTransform(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialIndex, images.length]);

  const handleToggleDoubleTapZoom = () => {
    const targetScale = currentScaleRef.current > 1.1 ? 1 : 2.4;
    currentScaleRef.current = targetScale;
    setIsZoomed(targetScale > 1);

    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: targetScale,
        damping: 16,
        stiffness: 200,
        useNativeDriver: true,
      }),
      Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
    ]).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) =>
        Math.abs(gestureState.dx) > 4 || Math.abs(gestureState.dy) > 4,

      onPanResponderGrant: (evt: GestureResponderEvent) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length === 2) {
          baseDistanceRef.current = getDistance(touches);
          pinchStartScaleRef.current = currentScaleRef.current;
        } else if (touches.length === 1) {
          const now = Date.now();
          if (now - lastTapRef.current < 280) {
            handleToggleDoubleTapZoom();
            lastTapRef.current = 0;
          } else {
            lastTapRef.current = now;
          }
        }
      },

      onPanResponderMove: (
        evt: GestureResponderEvent,
        gestureState: PanResponderGestureState
      ) => {
        const touches = evt.nativeEvent.touches;
        // Xử lý Pinch-to-Zoom bằng 2 ngón tay
        if (touches.length === 2) {
          const dist = getDistance(touches);
          if (!baseDistanceRef.current) {
            baseDistanceRef.current = dist;
            pinchStartScaleRef.current = currentScaleRef.current;
          } else if (baseDistanceRef.current > 0) {
            const nextScale = Math.min(
              Math.max((dist / baseDistanceRef.current) * pinchStartScaleRef.current, 1),
              3.5
            );
            currentScaleRef.current = nextScale;
            scaleAnim.setValue(nextScale);
            setIsZoomed(nextScale > 1.05);
          }
          return;
        }

        // Nếu đang phóng to: cho phép kéo di chuyển xem chi tiết ảnh
        if (currentScaleRef.current > 1.05) {
          translateX.setValue(gestureState.dx);
          translateY.setValue(gestureState.dy);
        } else {
          // Nếu ở kích thước 1x: hỗ trợ vuốt dọc xuống để đóng
          translateY.setValue(gestureState.dy);
          const progress = Math.min(Math.abs(gestureState.dy) / 260, 1);
          backdropOpacity.setValue(1 - progress * 0.55);
        }
      },

      onPanResponderRelease: (_, gestureState: PanResponderGestureState) => {
        baseDistanceRef.current = null;

        if (currentScaleRef.current <= 1.05) {
          // Vuốt xuống hoặc vuốt lên đủ xa để đóng trình xem ảnh
          if (Math.abs(gestureState.dy) > 110 || Math.abs(gestureState.vy) > 1.1) {
            onClose();
            return;
          }
          resetTransform(true);
        }
      },
    })
  ).current;

  const handleSelectIndex = (nextIdx: number) => {
    resetTransform(false);
    setCurrentIndex(nextIdx);
  };

  if (!visible || images.length === 0) return null;

  const activeUri = images[currentIndex] ?? images[0];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar barStyle="light-content" />
      <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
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
              onPress={handleToggleDoubleTapZoom}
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
        <View style={styles.canvasArea} {...panResponder.panHandlers}>
          <Animated.Image
            source={{ uri: activeUri }}
            resizeMode="contain"
            style={[
              styles.fullImage,
              {
                transform: [
                  { translateX },
                  { translateY },
                  { scale: scaleAnim },
                ],
              },
            ]}
          />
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
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 48,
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
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  topSub: {
    fontFamily: FONTS.regular,
    color: 'rgba(255,255,255,0.55)',
    fontSize: 11,
    marginTop: 2,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
  fullImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.72,
  },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    paddingBottom: 34,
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
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  navBtnDisabled: {
    opacity: 0.35,
  },
  navBtnText: {
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  dotsRow: {
    flexDirection: 'row',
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
