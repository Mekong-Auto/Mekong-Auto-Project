// src/components/SalesLeadPickerBar.tsx
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { Lead } from '../types/database';
import { COLORS, FONTS, MOTION, RADIUS, SPACING, type RoleThemePalette } from '../theme/tokens';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { hapticSelection } from '../utils/haptics';
import { MotionPressable } from './MotionPrimitives';

type SalesLeadPickerBarProps = {
  leads: Lead[];
  selectedLead: Lead | null;
  onSelectLead: (lead: Lead) => void;
  onCreateLead?: () => void;
  contextHint?: string;
};

function aiTierLabel(lead: Lead, theme: RoleThemePalette): { label: string; bg: string; color: string } | null {
  if (!lead.ai_classification || lead.ai_score === null) return null;
  if (lead.ai_classification === 'HOT') {
    return { label: `Nóng · ${lead.ai_score}đ`, bg: theme.errorSoft, color: theme.error };
  }
  if (lead.ai_classification === 'WARM') {
    return { label: `Ấm · ${lead.ai_score}đ`, bg: theme.warningSoft, color: theme.warning };
  }
  return { label: `Lạnh · ${lead.ai_score}đ`, bg: theme.mist, color: theme.muted };
}

export function SalesLeadPickerBar({
  leads,
  selectedLead,
  onSelectLead,
  onCreateLead,
  contextHint,
}: SalesLeadPickerBarProps) {
  const theme = useRoleTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filteredLeads = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter((lead) =>
      [lead.customer_name, lead.customer_phone, lead.lead_code, lead.interested_model_name]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q)),
    );
  }, [leads, query]);

  const selectedTier = selectedLead ? aiTierLabel(selectedLead, theme) : null;

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={
          selectedLead
            ? `Khách hàng đang chọn ${selectedLead.customer_name}. Chạm để đổi khách hàng`
            : 'Chưa chọn khách hàng. Chạm để chọn khách hàng tiềm năng'
        }
        style={[
          styles.bar,
          selectedLead
            ? { backgroundColor: theme.soft, borderColor: theme.accent }
            : { backgroundColor: theme.warningSoft, borderColor: theme.warningBg },
        ]}
        onPress={() => {
          hapticSelection();
          setQuery('');
          setOpen(true);
        }}
      >
        <View
          style={[
            styles.barIcon,
            { backgroundColor: theme.surface },
          ]}
        >
          <Ionicons
            name={selectedLead ? 'person-circle-outline' : 'person-add-outline'}
            size={21}
            color={selectedLead ? theme.primaryDark : theme.warning}
            accessible={false}
          />
        </View>
        <View style={styles.barBody}>
          <Text style={[styles.barCaption, { color: selectedLead ? theme.muted : theme.warning }]}>
            {selectedLead ? 'KHÁCH HÀNG ĐANG CHỌN' : 'CẦN CHỌN KHÁCH HÀNG'}
          </Text>
          <Text style={[styles.barName, { color: theme.ink }]} numberOfLines={1}>
            {selectedLead?.customer_name ?? 'Chạm để chọn khách hàng tiềm năng'}
          </Text>
          {selectedLead ? (
            <View style={styles.barMetaRow}>
              {!!selectedLead.customer_phone && (
                <Text style={[styles.barMeta, { color: theme.muted }]} numberOfLines={1}>
                  {selectedLead.customer_phone}
                </Text>
              )}
              {selectedTier && (
                <View style={[styles.tierPill, { backgroundColor: selectedTier.bg }]}>
                  <Text style={[styles.tierText, { color: selectedTier.color }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
                    {selectedTier.label}
                  </Text>
                </View>
              )}
            </View>
          ) : contextHint ? (
            <Text style={[styles.barMeta, { color: theme.muted }]} numberOfLines={1}>
              {contextHint}
            </Text>
          ) : null}
        </View>
        <View style={[styles.switchPill, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.switchPillText, { color: theme.primaryDark }]}>
            {selectedLead ? 'Đổi' : 'Chọn'}
          </Text>
          <Ionicons name="chevron-down" size={14} color={theme.primaryDark} accessible={false} />
        </View>
      </TouchableOpacity>

      <Modal
        visible={open}
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <View style={[styles.modalScreen, { backgroundColor: theme.canvas }]} accessibilityViewIsModal>
          <View style={[styles.modalHeader, { paddingTop: insets.top + SPACING.md, backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng danh sách chọn khách hàng"
              style={[styles.closeBtn, { backgroundColor: theme.mist }]}
              onPress={() => setOpen(false)}
            >
              <Ionicons name="close" size={22} color={theme.ink} />
            </Pressable>
            <View style={styles.modalHeaderCopy}>
              <Text accessibilityRole="header" style={[styles.modalTitle, { color: theme.ink }]}>
                Chọn khách hàng tiềm năng
              </Text>
              <Text style={[styles.modalSub, { color: theme.muted }]}>
                {leads.length} khách hàng đang quản lý
              </Text>
            </View>
            {onCreateLead && (
              <MotionPressable
                haptic="light"
                contentStyle={[styles.createBtn, { backgroundColor: theme.primary }]}
                accessibilityRole="button"
                accessibilityLabel="Tạo khách hàng tiềm năng mới"
                onPress={() => {
                  setOpen(false);
                  onCreateLead();
                }}
              >
                <Ionicons name="add" size={16} color={COLORS.white} accessible={false} />
                <Text style={styles.createBtnText}>Tạo mới</Text>
              </MotionPressable>
            )}
          </View>

          <View style={styles.searchWrap}>
            <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="search-outline" size={18} color={theme.muted} accessible={false} />
              <TextInput
                style={[styles.searchInput, { color: theme.ink }]}
                placeholder="Tìm theo tên, SĐT, mã Lead hoặc dòng xe…"
                placeholderTextColor={theme.muted}
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
                returnKeyType="search"
                accessibilityLabel="Tìm khách hàng tiềm năng"
              />
              {query.length > 0 && (
                <TouchableOpacity
                  style={styles.clearBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Xóa từ khóa tìm kiếm"
                  onPress={() => setQuery('')}
                >
                  <Ionicons name="close-circle" size={19} color={theme.muted} accessible={false} />
                </TouchableOpacity>
              )}
            </View>
          </View>

          <ScrollView
            contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + SPACING.xl }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {filteredLeads.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.emptyTitle, { color: theme.ink }]}>
                  {leads.length === 0 ? 'Chưa có khách hàng tiềm năng' : 'Không tìm thấy khách hàng phù hợp'}
                </Text>
                <Text style={[styles.emptySub, { color: theme.muted }]}>
                  {leads.length === 0
                    ? 'Tạo Lead mới để bắt đầu giữ số khung hoặc lập báo giá.'
                    : 'Thử nhập từ khóa khác hoặc tạo khách hàng mới.'}
                </Text>
                {onCreateLead && (
                  <MotionPressable
                    haptic="medium"
                    contentStyle={[styles.emptyCta, { backgroundColor: theme.primary }]}
                    accessibilityRole="button"
                    onPress={() => {
                      setOpen(false);
                      onCreateLead();
                    }}
                  >
                    <Ionicons name="person-add-outline" size={16} color={COLORS.white} accessible={false} />
                    <Text style={styles.createBtnText}>Tạo khách hàng mới</Text>
                  </MotionPressable>
                )}
              </View>
            ) : (
              filteredLeads.map((lead) => {
                const active = selectedLead?.lead_id === lead.lead_id;
                const tier = aiTierLabel(lead, theme);
                return (
                  <TouchableOpacity
                    key={lead.lead_id}
                    activeOpacity={0.82}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.leadRow,
                      { backgroundColor: theme.surface, borderColor: theme.line },
                      active && { backgroundColor: theme.soft, borderColor: theme.accent, borderWidth: 1.5 },
                    ]}
                    onPress={() => {
                      hapticSelection();
                      onSelectLead(lead);
                      setOpen(false);
                    }}
                  >
                    <View style={styles.leadRowCopy}>
                      <View style={styles.leadRowTop}>
                        <Text style={[styles.leadRowName, { color: theme.ink }]} numberOfLines={1}>
                          {lead.customer_name}
                        </Text>
                        {tier && (
                          <View style={[styles.tierPill, { backgroundColor: tier.bg }]}>
                            <Text style={[styles.tierText, { color: tier.color }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
                              {tier.label}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.leadRowMeta, { color: theme.muted }]} numberOfLines={1}>
                        {[lead.customer_phone, lead.lead_code, lead.interested_model_name]
                          .filter(Boolean)
                          .join(' · ') || 'Khách hàng showroom'}
                      </Text>
                    </View>
                    <Ionicons
                      name={active ? 'checkmark-circle' : 'chevron-forward'}
                      size={20}
                      color={active ? theme.interactiveAccent : theme.muted}
                      accessible={false}
                    />
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 62,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.lg,
    borderWidth: 1.25,
    marginBottom: SPACING.md,
  },
  barIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barBody: { flex: 1, minWidth: 0, gap: 2 },
  barCaption: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.4,
  },
  barName: {
    fontFamily: FONTS.extraBold,
    fontSize: 14.5,
  },
  barMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 1,
  },
  barMeta: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  tierPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  tierText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  switchPill: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  switchPillText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  modalScreen: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeaderCopy: { flex: 1, minWidth: 0 },
  modalTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    lineHeight: 22,
  },
  modalSub: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
  },
  createBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  createBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.white,
  },
  searchWrap: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 48,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONTS.medium,
    fontSize: 14,
    paddingVertical: 10,
  },
  clearBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    gap: SPACING.sm,
  },
  leadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 64,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  leadRowCopy: { flex: 1, minWidth: 0, gap: 4 },
  leadRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  leadRowName: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
  leadRowMeta: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    marginTop: SPACING.md,
    padding: SPACING.xl,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    textAlign: 'center',
  },
  emptySub: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  emptyCta: {
    marginTop: SPACING.xs,
    minHeight: 46,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
});
