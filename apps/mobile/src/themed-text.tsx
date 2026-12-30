import type { ComponentProps } from 'react';
import { Text as RNText } from 'react-native';
import { colors } from './theme';

/**
 * React Native's Text with the label colour as its default, so text that sets no colour stays
 * readable in dark mode (RN's own default is black). A colour in `style` still wins; `ref` is
 * passed on as a prop (React 19).
 */
export function Text({ style, ...rest }: ComponentProps<typeof RNText>) {
  return <RNText style={[{ color: colors.text }, style]} {...rest} />;
}
