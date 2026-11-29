import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { formStyles } from '../components/formStyles';
import { parseIsoDate } from '../domain/formatting';
import { RetirementProfile } from '../domain/penaltyFree';

type WelcomeScreenProps = {
  onStart: (profile: RetirementProfile) => void;
  onExploreDemo: () => void;
};

export function WelcomeScreen({ onStart, onExploreDemo }: WelcomeScreenProps) {
  const [name, setName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [error, setError] = useState<string | null>(null);

  function start() {
    const parsed = parseIsoDate(dateOfBirth);
    if (!parsed) {
      setError('Enter your date of birth as YYYY-MM-DD, for example 1980-06-15.');
      return;
    }
    onStart({ personId: 'me', displayName: name.trim(), dateOfBirth: parsed });
  }

  return (
    <ScrollView
      style={formStyles.container}
      contentContainerStyle={formStyles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={formStyles.heading}>Welcome to TapRetire</Text>
      <Text style={formStyles.subheading}>
        See how much of your retirement money you can reach without the 10% early-withdrawal penalty,
        and when the rest unlocks.
      </Text>

      <View style={formStyles.card}>
        <Text style={formStyles.label}>Name (optional)</Text>
        <TextInput style={formStyles.input} value={name} onChangeText={setName} placeholder="Your name" />
        <Text style={formStyles.label}>Date of birth (YYYY-MM-DD)</Text>
        <TextInput
          style={formStyles.input}
          value={dateOfBirth}
          onChangeText={(value) => {
            setDateOfBirth(value);
            setError(null);
          }}
          placeholder="1980-06-15"
          keyboardType="numbers-and-punctuation"
        />
        <Text style={formStyles.help}>Your age sets the 59½ and Rule of 55 dates.</Text>
        {error ? <Text style={formStyles.error}>{error}</Text> : null}
      </View>

      <Pressable style={formStyles.primaryButton} onPress={start}>
        <Text style={formStyles.primaryButtonText}>Start with my accounts</Text>
      </Pressable>
      <Pressable style={formStyles.secondaryButton} onPress={onExploreDemo}>
        <Text style={formStyles.secondaryButtonText}>Explore with demo data</Text>
      </Pressable>

      <Text style={formStyles.disclaimer}>
        Your data stays on this device. TapRetire provides educational planning estimates and does not
        provide tax, legal, or investment advice.
      </Text>
    </ScrollView>
  );
}
