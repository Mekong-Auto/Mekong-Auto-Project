// src/components/AdvisorVinScannerModal.tsx
import React, { useState } from 'react';
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, type BarcodeSettings } from 'expo-camera';

import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';
import { hapticSelection } from '../utils/haptics';

const WEB_VIN_SCANNER: BarcodeSettings = { barcodeTypes: ['qr'] };

export interface AdvisorVinScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScanned: (vin: string) => void;
  onDismiss?: () => void;
}

export function AdvisorVinScannerModal({
  visible,
  onClose,
  onScanned,
  onDismiss,
}: AdvisorVinScannerModalProps) {
  const [torchEnabled, setTorchEnabled] = useState(false);

  const handleClose = () => {
    setTorchEnabled(false);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onDismiss={Platform.OS === 'ios' ? onDismiss : undefined}
      onRequestClose={handleClose}
    >
      {visible && (
        <SafeAreaView style={styles.scannerContainer}>
          <View style={styles.scannerHeader}>
            <Text style={styles.scannerTitle} numberOfLines={1}>
              Quét mã vạch / QR số VIN
            </Text>
            {Platform.OS !== 'web' && (
              <TouchableOpacity
                style={[styles.torchScannerBtn, torchEnabled && styles.torchScannerBtnActive]}
                onPress={() => {
                  hapticSelection();
                  setTorchEnabled((prev) => !prev);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: torchEnabled }}
                accessibilityLabel={torchEnabled ? 'Tắt đèn pin' : 'Bật đèn pin hỗ trợ quét VIN'}
              >
                <Ionicons
                  name={torchEnabled ? 'flashlight' : 'flashlight-outline'}
                  size={17}
                  color={torchEnabled ? '#1B1406' : '#F4F9FA'}
                  accessible={false}
                />
                <Text
                  style={[
                    styles.torchScannerText,
                    torchEnabled && styles.torchScannerTextActive,
                  ]}
                >
                  {torchEnabled ? 'Đèn bật' : 'Đèn pin'}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.closeScanner}
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel="Đóng quét VIN"
            >
              <Ionicons name="close" size={18} color="#FF9C8C" accessible={false} />
              <Text style={styles.closeScannerText}>Đóng</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.scannerViewport}>
            <CameraView
              style={styles.cameraPreview}
              enableTorch={torchEnabled}
              barcodeScannerSettings={Platform.OS === 'web' ? WEB_VIN_SCANNER : undefined}
              onBarcodeScanned={({ data }) => {
                const trimmed = data.trim();
                if (!trimmed) return;
                setTorchEnabled(false);
                onScanned(trimmed.toUpperCase());
              }}
            />
            <View style={styles.scannerOverlay} pointerEvents="none">
              <View style={styles.scannerReticle}>
                <View style={[styles.reticleCorner, styles.reticleTL]} />
                <View style={[styles.reticleCorner, styles.reticleTR]} />
                <View style={[styles.reticleCorner, styles.reticleBL]} />
                <View style={[styles.reticleCorner, styles.reticleBR]} />
              </View>
              <View style={styles.scannerHintPill}>
                <Text style={styles.scannerHintText}>
                  Căn mã vạch VIN vào giữa khung
                </Text>
              </View>
            </View>
          </View>
        </SafeAreaView>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  scannerContainer: { flex: 1, backgroundColor: '#000' },
  scannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    backgroundColor: '#0B1A1E',
  },
  scannerTitle: {
    flex: 1,
    fontFamily: FONTS.bold,
    color: '#F4F9FA',
    fontSize: 16,
  },
  closeScanner: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  closeScannerText: {
    fontFamily: FONTS.bold,
    color: '#FF9C8C',
    fontSize: 14,
  },
  torchScannerBtn: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  torchScannerBtnActive: {
    backgroundColor: '#FDE68A',
    borderColor: '#FDE68A',
  },
  torchScannerText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#F4F9FA',
  },
  torchScannerTextActive: {
    color: '#1B1406',
  },
  scannerViewport: { flex: 1, position: 'relative' },
  cameraPreview: { flex: 1 },
  scannerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: SPACING.lg,
  },
  scannerReticle: {
    width: '100%',
    maxWidth: 320,
    height: 150,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  reticleCorner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: '#5EE3F2',
  },
  reticleTL: { top: -2, left: -2, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: RADIUS.md },
  reticleTR: { top: -2, right: -2, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: RADIUS.md },
  reticleBL: { bottom: -2, left: -2, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: RADIUS.md },
  reticleBR: { bottom: -2, right: -2, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: RADIUS.md },
  scannerHintPill: {
    backgroundColor: 'rgba(11, 42, 47, 0.84)',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.sm,
  },
  scannerHintText: {
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.white,
    textAlign: 'center',
  },
});
