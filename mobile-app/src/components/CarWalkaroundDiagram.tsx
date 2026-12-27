// src/components/CarWalkaroundDiagram.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { FONTS, MOTION, RADIUS, SPACING } from '../theme/tokens';
import { hapticSelection } from '../utils/haptics';

export interface CarWalkaroundZone {
  id: 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT' | 'WHEEL';
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export interface CarWalkaroundDiagramProps {
  zones: readonly CarWalkaroundZone[];
  selectedZones: string[];
  activeZoneLabel: string;
  photoCountByZone: Record<string, number>;
  disabled?: boolean;
  onToggleZone: (zoneLabel: string) => void;
}

/**
 * #1 Interactive 2D Top-Down Car Walkaround Diagram for Service Advisors.
 * Tap directly on Front Bumper, Rear Bumper, Left/Right Flanks, or Wheels
 * to mark inspection areas and track live per-zone photo counts.
 */
export function CarWalkaroundDiagram({
  zones,
  selectedZones,
  activeZoneLabel,
  photoCountByZone,
  disabled = false,
  onToggleZone,
}: CarWalkaroundDiagramProps) {
  const theme = useRoleTheme();

  const labelById = Object.fromEntries(zones.map((z) => [z.id, z.label])) as Record<
    CarWalkaroundZone['id'],
    string
  >;

  const isSelected = (id: CarWalkaroundZone['id']) => selectedZones.includes(labelById[id]);
  const countFor = (id: CarWalkaroundZone['id']) => photoCountByZone[labelById[id]] ?? 0;

  const handleZonePress = (id: CarWalkaroundZone['id']) => {
    if (disabled) return;
    const label = labelById[id];
    if (!label) return;
    hapticSelection();
    onToggleZone(label);
  };

  const zoneFill = (id: CarWalkaroundZone['id']) =>
    isSelected(id) ? theme.interactiveAccent : theme.soft;
  const zoneFillOpacity = (id: CarWalkaroundZone['id']) => (isSelected(id) ? 0.30 : 0.72);
  const zoneStroke = (id: CarWalkaroundZone['id']) =>
    isSelected(id) ? theme.interactiveAccent : theme.accent;
  const badgeFill = (id: CarWalkaroundZone['id']) =>
    isSelected(id) || countFor(id) > 0 ? theme.badgeBg : theme.surface;
  const badgeStroke = (id: CarWalkaroundZone['id']) =>
    isSelected(id) || countFor(id) > 0 ? theme.interactiveAccent : theme.border;
  const badgeTextColor = (id: CarWalkaroundZone['id']) =>
    isSelected(id) || countFor(id) > 0 ? theme.badgeInk : theme.ink;
  const badgeText = (id: CarWalkaroundZone['id']) => {
    const count = countFor(id);
    if (count > 0) return String(count);
    return isSelected(id) ? '✓' : '+';
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.mist, borderColor: theme.line }]}>
      <View style={styles.diagramRow}>
        <View style={styles.svgWrap}>
          <Svg width={156} height={184} viewBox="0 0 220 260" accessibilityLabel="Sơ đồ thân vỏ xe tương tác">
            <Ellipse cx="110" cy="132" rx="74" ry="110" fill={theme.mist2} />
            <Path
              d="M62 46 C62 24 82 14 110 14 C138 14 158 24 158 46 L163 206 C163 230 142 244 110 244 C78 244 57 230 57 206 Z"
              fill={theme.surface}
              stroke={theme.ink}
              strokeWidth="2.2"
            />
            <Path
              d="M72 86 C76 70 92 64 110 64 C128 64 144 70 148 86 L144 108 H76 Z"
              fill={theme.soft}
              stroke={theme.accent}
              strokeWidth="1.4"
            />
            <Rect
              x="77"
              y="110"
              width="66"
              height="58"
              rx="10"
              fill={theme.mist}
              stroke={theme.border}
              strokeWidth="1.2"
            />
            <Path
              d="M78 172 H142 L145 190 C138 198 124 202 110 202 C96 202 82 198 75 190 Z"
              fill={theme.soft}
              stroke={theme.accent}
              strokeWidth="1.4"
            />

            {/* FRONT */}
            <G onPress={() => handleZonePress('FRONT')}>
              <Path
                d="M64 46 C66 24 85 16 110 16 C135 16 154 24 156 46 L150 58 H70 Z"
                fill={zoneFill('FRONT')}
                fillOpacity={zoneFillOpacity('FRONT')}
                stroke={zoneStroke('FRONT')}
                strokeWidth={isSelected('FRONT') ? 2.4 : 1.5}
              />
              <Circle
                cx="110"
                cy="36"
                r="12"
                fill={badgeFill('FRONT')}
                stroke={badgeStroke('FRONT')}
                strokeWidth="1.2"
              />
              <SvgText x="110" y="40.5" textAnchor="middle" fill={badgeTextColor('FRONT')} fontSize="12" fontWeight="700">
                {badgeText('FRONT')}
              </SvgText>
            </G>

            {/* REAR */}
            <G onPress={() => handleZonePress('REAR')}>
              <Path
                d="M70 206 H150 L156 218 C151 236 134 242 110 242 C86 242 69 236 64 218 Z"
                fill={zoneFill('REAR')}
                fillOpacity={zoneFillOpacity('REAR')}
                stroke={zoneStroke('REAR')}
                strokeWidth={isSelected('REAR') ? 2.4 : 1.5}
              />
              <Circle
                cx="110"
                cy="224"
                r="12"
                fill={badgeFill('REAR')}
                stroke={badgeStroke('REAR')}
                strokeWidth="1.2"
              />
              <SvgText x="110" y="228.5" textAnchor="middle" fill={badgeTextColor('REAR')} fontSize="12" fontWeight="700">
                {badgeText('REAR')}
              </SvgText>
            </G>

            {/* LEFT */}
            <G onPress={() => handleZonePress('LEFT')}>
              <Path
                d="M56 66 L70 72 L68 192 L56 196 C52 154 52 108 56 66 Z"
                fill={zoneFill('LEFT')}
                fillOpacity={zoneFillOpacity('LEFT')}
                stroke={zoneStroke('LEFT')}
                strokeWidth={isSelected('LEFT') ? 2.2 : 1.4}
              />
              <Circle
                cx="39"
                cy="132"
                r="12"
                fill={badgeFill('LEFT')}
                stroke={badgeStroke('LEFT')}
                strokeWidth="1.2"
              />
              <SvgText x="39" y="136.5" textAnchor="middle" fill={badgeTextColor('LEFT')} fontSize="12" fontWeight="700">
                {badgeText('LEFT')}
              </SvgText>
            </G>

            {/* RIGHT */}
            <G onPress={() => handleZonePress('RIGHT')}>
              <Path
                d="M164 66 L150 72 L152 192 L164 196 C168 154 168 108 164 66 Z"
                fill={zoneFill('RIGHT')}
                fillOpacity={zoneFillOpacity('RIGHT')}
                stroke={zoneStroke('RIGHT')}
                strokeWidth={isSelected('RIGHT') ? 2.2 : 1.4}
              />
              <Circle
                cx="181"
                cy="132"
                r="12"
                fill={badgeFill('RIGHT')}
                stroke={badgeStroke('RIGHT')}
                strokeWidth="1.2"
              />
              <SvgText x="181" y="136.5" textAnchor="middle" fill={badgeTextColor('RIGHT')} fontSize="12" fontWeight="700">
                {badgeText('RIGHT')}
              </SvgText>
            </G>

            {/* WHEELS */}
            <G onPress={() => handleZonePress('WHEEL')}>
              <Rect
                x="47"
                y="54"
                width="12"
                height="30"
                rx="5"
                fill={isSelected('WHEEL') ? theme.primary : theme.ink3}
                stroke={theme.ink}
                strokeWidth="1.2"
              />
              <Rect
                x="161"
                y="54"
                width="12"
                height="30"
                rx="5"
                fill={isSelected('WHEEL') ? theme.primary : theme.ink3}
                stroke={theme.ink}
                strokeWidth="1.2"
              />
              <Rect
                x="47"
                y="178"
                width="12"
                height="30"
                rx="5"
                fill={isSelected('WHEEL') ? theme.primary : theme.ink3}
                stroke={theme.ink}
                strokeWidth="1.2"
              />
              <Rect
                x="161"
                y="178"
                width="12"
                height="30"
                rx="5"
                fill={isSelected('WHEEL') ? theme.primary : theme.ink3}
                stroke={theme.ink}
                strokeWidth="1.2"
              />
            </G>
          </Svg>
        </View>

        <View style={styles.legendCol}>
          <Text style={[styles.hintTitle, { color: theme.ink }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
            Chạm trực tiếp lên xe
          </Text>
          <Text style={[styles.hintSub, { color: theme.muted }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
            Đang gắn thẻ ảnh cho:{' '}
            <Text style={{ fontFamily: FONTS.bold, color: theme.primaryDark }}>
              {activeZoneLabel}
            </Text>
          </Text>
          <View style={styles.zoneChipsWrap}>
            {zones.map((z) => {
              const selected = selectedZones.includes(z.label);
              const count = photoCountByZone[z.label] ?? 0;
              return (
                <TouchableOpacity
                  key={z.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected, disabled }}
                  disabled={disabled}
                  onPress={() => handleZonePress(z.id)}
                  style={[
                    styles.zoneChip,
                    { backgroundColor: theme.surface, borderColor: theme.line },
                    selected && { backgroundColor: theme.soft, borderColor: theme.interactiveAccent },
                  ]}
                >
                  <Ionicons
                    name={z.icon}
                    size={13}
                    color={selected ? theme.primaryDark : theme.muted}
                    accessible={false}
                  />
                  <Text
                    style={[
                      styles.zoneChipText,
                      { color: theme.muted },
                      selected && { color: theme.primaryDark, fontFamily: FONTS.bold },
                    ]}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    {z.label}
                    {count > 0 ? ` (${count})` : ''}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  diagramRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flexWrap: 'wrap',
  },
  svgWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  legendCol: {
    flex: 1,
    minWidth: 168,
    gap: 6,
  },
  hintTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  hintSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
  },
  zoneChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  zoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1.25,
  },
  zoneChipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
  },
});
