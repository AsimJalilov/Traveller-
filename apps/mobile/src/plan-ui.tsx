import type { ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { AppIcon, type IonName, type SfName } from './app-icon';
import type { PlanCategory, PlanItem } from './plan-api';
import { radii, semantic, textStyle } from './theme';
import { Text } from './themed-text';
import { MoreButton } from './ui';

/** Gün-gün plan pieces shared by the plan screen and the offline pack screen. */
export const CATEGORY_ICON: Record<PlanCategory, { sf: SfName; ion: IonName }> = {
  sight: { sf: 'building.columns', ion: 'business-outline' },
  food: { sf: 'fork.knife', ion: 'restaurant-outline' },
  transport: { sf: 'bus', ion: 'bus-outline' },
  stay: { sf: 'bed.double', ion: 'bed-outline' },
  other: { sf: 'star', ion: 'star-outline' },
};

const openUrl = (url: string) => void Linking.openURL(url);

/** One item row: time (or category icon), title, category · place, note, editor; map + "…". */
export function PlanItemRow({
  item,
  actions,
  mapLabel,
  menuLabel,
}: {
  item: Pick<
    PlanItem,
    'startTime' | 'endTime' | 'category' | 'categoryText' | 'title' | 'place' | 'note' | 'mapsUrl'
  > & { editedBy?: string | null };
  actions?: { label: string; onPress: () => void; destructive?: boolean }[];
  mapLabel: string;
  menuLabel?: string;
}) {
  const icon = CATEGORY_ICON[item.category] ?? CATEGORY_ICON.other;
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, paddingLeft: 16 }}>
      <View style={{ width: 48, paddingTop: 2 }} importantForAccessibility="no-hide-descendants">
        {item.startTime ? (
          <>
            <Text style={[textStyle.subhead, { color: semantic.label, fontWeight: '600' }]}>
              {item.startTime}
            </Text>
            {item.endTime ? (
              <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
                {item.endTime}
              </Text>
            ) : null}
          </>
        ) : (
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              backgroundColor: semantic.tintSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon sf={icon.sf} ion={icon.ion} size={18} color={semantic.tint} />
          </View>
        )}
      </View>
      <View
        style={{ flex: 1, gap: 2, paddingVertical: 2 }}
        accessible
        accessibilityLabel={[
          item.startTime ? `${item.startTime}${item.endTime ? `–${item.endTime}` : ''}` : null,
          item.title,
          item.categoryText,
          item.place,
          item.note,
          item.editedBy,
        ]
          .filter(Boolean)
          .join(', ')}
      >
        <Text style={[textStyle.body, { color: semantic.label }]}>{item.title}</Text>
        <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
          {item.place ? `${item.categoryText} · ${item.place}` : item.categoryText}
        </Text>
        {item.note ? (
          <Text numberOfLines={4} style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
            {item.note}
          </Text>
        ) : null}
        {item.editedBy ? (
          <Text style={[textStyle.caption, { color: semantic.secondaryLabel }]}>
            {item.editedBy}
          </Text>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={mapLabel}
          onPress={() => openUrl(item.mapsUrl)}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <AppIcon sf="mappin.and.ellipse" ion="location-outline" size={22} color={semantic.tint} />
        </Pressable>
        {actions ? (
          <MoreButton label={menuLabel ?? item.title} actions={actions} />
        ) : (
          <View style={{ width: 8 }} />
        )}
      </View>
    </View>
  );
}

/** A grouped block of rows with hairline separators (items need a fuller row than ListRow). */
export function PlanGroup({ children }: { children: ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <View
      style={{
        backgroundColor: semantic.secondaryGroupedBackground,
        borderRadius: radii.group,
        borderCurve: 'continuous',
        overflow: 'hidden',
      }}
    >
      {children.map((c, i) => (
        <View key={i}>
          {i > 0 ? (
            <View
              style={{
                height: StyleSheet.hairlineWidth,
                backgroundColor: semantic.separator,
                marginLeft: 16,
              }}
            />
          ) : null}
          {c}
        </View>
      ))}
    </View>
  );
}

export function DayHeader({
  title,
  dateText,
  routeUrl,
  routeLabel,
}: {
  title: string;
  dateText: string;
  routeUrl: string | null;
  routeLabel: string;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 8,
        paddingHorizontal: 4,
      }}
    >
      <View accessible accessibilityRole="header" style={{ flexShrink: 1 }}>
        <Text style={[textStyle.title3, { color: semantic.label }]}>{title}</Text>
        <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>{dateText}</Text>
      </View>
      {routeUrl ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => openUrl(routeUrl)}
          style={{
            minHeight: 44,
            justifyContent: 'center',
            flexDirection: 'row',
            gap: 4,
            alignItems: 'center',
          }}
        >
          <AppIcon
            sf="point.topleft.down.to.point.bottomright.curvepath"
            ion="git-commit-outline"
            size={16}
            color={semantic.tint}
          />
          <Text style={[textStyle.subhead, { color: semantic.tint, fontWeight: '600' }]}>
            {routeLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
