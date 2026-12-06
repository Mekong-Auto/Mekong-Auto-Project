import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { COLORS } from '../theme/tokens';
import { getCatalogVehicleImage } from '../utils/vehicleImage';

export function VehicleThumbnail({
  imageUrl,
  modelName,
  color,
  style,
}: {
  imageUrl?: string | null;
  modelName?: string;
  color?: string;
  style: StyleProp<ViewStyle>;
}) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const url = imageUrl?.trim();
  const remote = url && url !== failedUrl ? url : undefined;
  const source = remote ? { uri: remote } : getCatalogVehicleImage(modelName, color);

  return (
    <View accessible={false} style={[styles.frame, style]}>
      {source !== undefined ? (
        <Image
          style={StyleSheet.absoluteFill}
          source={source}
          contentFit="contain"
          cachePolicy="memory-disk"
          recyclingKey={remote || modelName}
          onError={remote ? () => setFailedUrl(remote) : undefined}
        />
      ) : (
        <Ionicons name="car-outline" color={COLORS.brand600} size={22} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { justifyContent: 'center', alignItems: 'center' },
});
