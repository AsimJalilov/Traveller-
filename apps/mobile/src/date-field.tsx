import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, Pressable, View } from 'react-native';
import { Text } from './themed-text';
import { useI18n } from './i18n';
import { formatDate } from './i18n-core';
import { colors } from './theme';
import { styles } from './ui';

export interface DateFieldProps {
  label: string;
  /** YYYY-MM-DD */
  value: string;
  onChange: (value: string) => void;
  /** Help text for typed dates; only the web fallback shows it. */
  hint?: string;
  /** Earliest / latest day (YYYY-MM-DD); default earliest = today, no latest. */
  min?: string;
  max?: string;
  /** Shown while `value` is "" (optional dates); the picker then opens on today. */
  emptyLabel?: string;
  /** Screen-reader label (defaults to "label: date"). */
  a11yLabel?: string;
}

const toDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y ?? NaN, (m ?? 1) - 1, d ?? 1);
  return Number.isNaN(date.getTime()) ? new Date() : date;
};
const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The phone's own date picker: compact on iOS, the system dialog on Android. */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  emptyLabel,
  a11yLabel,
}: DateFieldProps) {
  const { locale } = useI18n();
  const date = toDate(value);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const minimumDate = min ? toDate(min) : today;
  const maximumDate = max ? toDate(max) : undefined;
  const shown = value ? formatDate(locale, value) : (emptyLabel ?? '');

  if (Platform.OS === 'ios' && (value || !emptyLabel)) {
    return (
      <View>
        <Text style={styles.label}>{label}</Text>
        <DateTimePicker
          value={date}
          mode="date"
          display="compact"
          locale={locale}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          accentColor={colors.brand}
          accessibilityLabel={a11yLabel ?? label}
          onChange={(_, d) => d && onChange(toIso(d))}
          style={{ alignSelf: 'flex-start', minHeight: 44 }}
        />
      </View>
    );
  }
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11yLabel ?? `${label}: ${shown}`}
        onPress={() => {
          // iOS with an empty optional date: start the compact picker on today.
          if (Platform.OS === 'ios') return onChange(toIso(today));
          DateTimePickerAndroid.open({
            value: date,
            mode: 'date',
            minimumDate,
            maximumDate,
            onChange: (event, d) => {
              if (event.type === 'set' && d) onChange(toIso(d));
            },
          });
        }}
        style={[styles.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}
      >
        <Ionicons name="calendar-outline" size={18} color={colors.brand} />
        <Text style={{ color: value ? colors.text : colors.muted, fontSize: 16 }}>{shown}</Text>
      </Pressable>
    </View>
  );
}
