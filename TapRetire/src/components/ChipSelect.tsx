import { Pressable, Text, View } from 'react-native';
import { formStyles } from './formStyles';

type ChipSelectProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
};

export function ChipSelect<T extends string>({ options, value, onChange }: ChipSelectProps<T>) {
  return (
    <View style={formStyles.chipRow}>
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[formStyles.chip, isActive ? formStyles.chipActive : null]}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
          >
            <Text style={[formStyles.chipText, isActive ? formStyles.chipTextActive : null]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
