import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, Pressable, Text, View } from 'react-native';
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
}

const toDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y ?? NaN, (m ?? 1) - 1, d ?? 1);
  return Number.isNaN(date.getTime()) ? new Date() : date;
};
const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The phone's own date picker: compact on iOS, the system dialog on Android. */
export function DateField({ label, value, onChange }: DateFieldProps) {
  const { locale } = useI18n();
  const date = toDate(value);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (Platform.OS === 'ios') {
    return (
      <View>
        <Text style={styles.label}>{label}</Text>
        <DateTimePicker
          value={date}
          mode="date"
          display="compact"
          locale={locale}
          minimumDate={today}
          accentColor={colors.brand}
          accessibilityLabel={label}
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
        accessibilityLabel={`${label}: ${formatDate(locale, value)}`}
        onPress={() =>
          DateTimePickerAndroid.open({
            value: date,
            mode: 'date',
            minimumDate: today,
            onChange: (event, d) => {
              if (event.type === 'set' && d) onChange(toIso(d));
            },
          })
        }
        style={[styles.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}
      >
        <Ionicons name="calendar-outline" size={18} color={colors.brand} />
        <Text style={{ color: colors.text, fontSize: 16 }}>{formatDate(locale, value)}</Text>
      </Pressable>
    </View>
  );
}
