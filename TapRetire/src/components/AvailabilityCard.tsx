import { StyleSheet, Text, View } from 'react-native';

export type AvailabilityTone = 'neutral' | 'availableNow' | 'nearTerm' | 'future' | 'distantFuture';

type AvailabilityCardProps = {
  title: string;
  amount: number;
  subtitle?: string;
  tone?: AvailabilityTone;
  toneIntensity?: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(start: number, end: number, t: number): number {
  return Math.round(start + (end - start) * t);
}

function getNearTermColors(intensityRaw: number): {
  backgroundColor: string;
  borderColor: string;
  amountColor: string;
  titleColor: string;
  subtitleColor: string;
} {
  const intensity = clamp(intensityRaw, 0, 1);
  const startBg = { r: 236, g: 253, b: 245 };
  const endBg = { r: 187, g: 247, b: 208 };
  const startBorder = { r: 134, g: 239, b: 172 };
  const endBorder = { r: 34, g: 197, b: 94 };
  const startText = { r: 21, g: 128, b: 61 };
  const endText = { r: 22, g: 101, b: 52 };

  return {
    backgroundColor: `rgb(${lerp(startBg.r, endBg.r, intensity)}, ${lerp(startBg.g, endBg.g, intensity)}, ${lerp(startBg.b, endBg.b, intensity)})`,
    borderColor: `rgb(${lerp(startBorder.r, endBorder.r, intensity)}, ${lerp(startBorder.g, endBorder.g, intensity)}, ${lerp(startBorder.b, endBorder.b, intensity)})`,
    amountColor: `rgb(${lerp(startText.r, endText.r, intensity)}, ${lerp(startText.g, endText.g, intensity)}, ${lerp(startText.b, endText.b, intensity)})`,
    titleColor: '#166534',
    subtitleColor: '#166534',
  };
}

function getToneColors(tone: AvailabilityTone, toneIntensity: number) {
  if (tone === 'availableNow') {
    return {
      backgroundColor: '#dcfce7',
      borderColor: '#22c55e',
      amountColor: '#166534',
      titleColor: '#166534',
      subtitleColor: '#166534',
    };
  }

  if (tone === 'nearTerm') {
    return getNearTermColors(toneIntensity);
  }

  if (tone === 'future') {
    return {
      backgroundColor: '#f8fafc',
      borderColor: '#cbd5e1',
      amountColor: '#334155',
      titleColor: '#475569',
      subtitleColor: '#64748b',
    };
  }

  if (tone === 'distantFuture') {
    return {
      backgroundColor: '#f8fafc',
      borderColor: '#e2e8f0',
      amountColor: '#64748b',
      titleColor: '#64748b',
      subtitleColor: '#94a3b8',
    };
  }

  return {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    amountColor: '#0f172a',
    titleColor: '#475569',
    subtitleColor: '#64748b',
  };
}

export function AvailabilityCard({
  title,
  amount,
  subtitle,
  tone = 'neutral',
  toneIntensity = 0,
}: AvailabilityCardProps) {
  const colors = getToneColors(tone, toneIntensity);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.backgroundColor,
          borderColor: colors.borderColor,
        },
      ]}
    >
      <Text style={[styles.title, { color: colors.titleColor }]}>{title}</Text>
      <Text style={[styles.amount, { color: colors.amountColor }]}>${amount.toLocaleString()}</Text>
      {subtitle ? <Text style={[styles.subtitle, { color: colors.subtitleColor }]}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  title: {
    fontSize: 14,
    marginBottom: 6,
  },
  amount: {
    fontSize: 24,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 4,
  },
});
