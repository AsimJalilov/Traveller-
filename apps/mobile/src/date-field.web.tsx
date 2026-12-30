import { TextInput, View } from 'react-native';
import { Text } from './themed-text';
import type { DateFieldProps } from './date-field';
import { styles } from './ui';

/** Web preview: the native picker has no web version, so dates are typed. */
export function DateField({ label, value, onChange, hint, emptyLabel, a11yLabel }: DateFieldProps) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        style={styles.input}
        maxLength={10}
        accessibilityLabel={a11yLabel ?? label}
        accessibilityHint={hint}
        placeholder={hint ?? emptyLabel}
      />
    </View>
  );
}
