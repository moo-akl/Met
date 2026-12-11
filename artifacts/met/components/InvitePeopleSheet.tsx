import { Feather } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";

export type InvitePerson = {
  id: string;
  name: string;
  imageUri?: string | null;
};

type Props = {
  visible: boolean;
  title: string;
  people: InvitePerson[];
  selectedIds: string[];
  onChangeSelectedIds: (ids: string[]) => void;
  onClose: () => void;
  onConfirm?: () => void;
  emptyLabel: string;
  searchLabel?: string;
  confirmLabel?: string;
  confirming?: boolean;
  confirmDisabled?: boolean;
};

export default function InvitePeopleSheet({
  visible,
  title,
  people,
  selectedIds,
  onChangeSelectedIds,
  onClose,
  onConfirm,
  emptyLabel,
  searchLabel,
  confirmLabel,
  confirming = false,
  confirmDisabled = false,
}: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const [search, setSearch] = useState("");
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const filteredPeople = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const matching = query
      ? people.filter((person) =>
          person.name.toLocaleLowerCase().includes(query),
        )
      : people;
    return [...matching].sort((left, right) => {
      const selectedOrder =
        Number(selected.has(right.id)) - Number(selected.has(left.id));
      return selectedOrder || left.name.localeCompare(right.name);
    });
  }, [people, search, selected]);

  const toggle = (personId: string) => {
    onChangeSelectedIds(
      selected.has(personId)
        ? selectedIds.filter((id) => id !== personId)
        : [...selectedIds, personId],
    );
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      visible={visible}
    >
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.root, { backgroundColor: colors.background }]}
      >
        <View
          style={[
            styles.header,
            { borderBottomColor: colors.border, paddingTop: insets.top + 8 },
          ]}
        >
          <View style={styles.headerCopy}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            <Text style={[styles.count, { color: colors.mutedForeground }]}>
              {t("tabs.events.inviteSelectedCount", {
                count: selectedIds.length,
              })}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.done")}
            onPress={onClose}
            style={styles.closeButton}
            testID="invite-people-done"
          >
            <Feather name="x" size={22} color={colors.text} />
          </Pressable>
        </View>

        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Feather name="search" size={18} color={colors.mutedForeground} />
          <TextInput
            accessibilityLabel={searchLabel ?? t("common.search")}
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setSearch}
            placeholder={searchLabel ?? t("common.search")}
            placeholderTextColor={colors.mutedForeground}
            returnKeyType="search"
            style={[styles.searchInput, { color: colors.text }]}
            testID="invite-people-search"
            value={search}
          />
          {search ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              onPress={() => setSearch("")}
              hitSlop={8}
            >
              <Feather name="x-circle" size={17} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>

        {selectedIds.length > 0 ? (
          <View style={styles.selectedSummary}>
            <Feather name="check-circle" size={16} color={colors.primary} />
            <Text style={[styles.selectedText, { color: colors.primary }]}>
              {t("tabs.events.inviteSelectedCount", {
                count: selectedIds.length,
              })}
            </Text>
          </View>
        ) : null}

        <FlatList
          data={filteredPeople}
          keyExtractor={(person) => person.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.listContent,
            filteredPeople.length === 0 && styles.emptyListContent,
          ]}
          ListEmptyComponent={
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              {emptyLabel}
            </Text>
          }
          renderItem={({ item }) => {
            const isSelected = selected.has(item.id);
            return (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                onPress={() => toggle(item.id)}
                style={[
                  styles.personRow,
                  { borderBottomColor: colors.border },
                ]}
                testID={`invite-person-${item.id}`}
              >
                {item.imageUri ? (
                  <Image source={{ uri: item.imageUri }} style={styles.avatar} />
                ) : (
                  <View
                    style={[
                      styles.avatar,
                      styles.avatarFallback,
                      { backgroundColor: colors.muted },
                    ]}
                  >
                    <Text style={[styles.initial, { color: colors.text }]}>
                      {item.name.trim().charAt(0).toLocaleUpperCase() || "?"}
                    </Text>
                  </View>
                )}
                <Text
                  numberOfLines={1}
                  style={[styles.personName, { color: colors.text }]}
                >
                  {item.name}
                </Text>
                <Feather
                  name={isSelected ? "check-circle" : "circle"}
                  size={21}
                  color={isSelected ? colors.primary : colors.mutedForeground}
                />
              </Pressable>
            );
          }}
        />

        <View
          style={[
            styles.footer,
            {
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 14),
              backgroundColor: colors.background,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            disabled={confirming || confirmDisabled}
            onPress={onConfirm ?? onClose}
            style={[
              styles.doneButton,
              {
                backgroundColor: colors.primary,
                opacity: confirming || confirmDisabled ? 0.6 : 1,
              },
            ]}
            testID="invite-people-confirm"
          >
            {confirming ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : (
              <Text style={[styles.doneText, { color: colors.primaryForeground }]}>
                {confirmLabel ?? t("common.done")}
                {!confirmLabel && selectedIds.length > 0 ? ` · ${selectedIds.length}` : ""}
              </Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    minHeight: 74,
    paddingHorizontal: 20,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerCopy: { gap: 4 },
  title: { fontSize: 21, fontWeight: "700" },
  count: { fontSize: 13, fontWeight: "500" },
  closeButton: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  searchBox: {
    minHeight: 48,
    marginHorizontal: 18,
    marginTop: 16,
    marginBottom: 6,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchInput: { flex: 1, minHeight: 44, fontSize: 16 },
  selectedSummary: {
    minHeight: 34,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectedText: { fontSize: 13, fontWeight: "600" },
  listContent: { paddingHorizontal: 18, paddingBottom: 12 },
  emptyListContent: { flexGrow: 1, justifyContent: "center" },
  emptyText: { textAlign: "center", fontSize: 15, lineHeight: 22, padding: 24 },
  personRow: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: { width: 42, height: 42, borderRadius: 21 },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  initial: { fontSize: 16, fontWeight: "700" },
  personName: { flex: 1, fontSize: 15, fontWeight: "600" },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  doneButton: {
    minHeight: 50,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: { fontSize: 15, fontWeight: "700" },
});
