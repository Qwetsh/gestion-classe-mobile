import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { theme } from '../constants/theme';
import { generatePseudonym, normalizeName } from '../utils';
import { pseudoKey } from '../services/import/importPlan';

/**
 * Associer un vrai nom à un élève qui n'en a pas sur ce téléphone (élève récupéré chez un
 * collègue, ou pseudo ambigu laissé de côté par l'import). Le nom reste sur le téléphone.
 * Si le nom saisi ne donne pas le pseudo de l'élève, on demande confirmation.
 */
export function LinkRealNameModal({
  visible,
  pseudo,
  onCancel,
  onSave,
}: {
  visible: boolean;
  pseudo: string;
  onCancel: () => void;
  onSave: (firstName: string, lastName: string) => void;
}) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');

  useEffect(() => {
    if (visible) {
      setFirstName('');
      setLastName('');
    }
  }, [visible]);

  const ready = firstName.trim() !== '' && lastName.trim() !== '';

  const handleSave = () => {
    if (!ready) return;
    const first = normalizeName(firstName);
    const last = normalizeName(lastName);
    const wouldBe = generatePseudonym(first, last);
    if (pseudoKey(wouldBe) === pseudoKey(pseudo)) {
      onSave(first, last);
      return;
    }
    Alert.alert(
      'Le nom ne correspond pas au pseudo',
      `Cet élève s'appelle « ${pseudo} » ; le nom saisi donnerait « ${wouldBe} ».\n\nAssocier quand même ?`,
      [
        { text: 'Corriger', style: 'cancel' },
        { text: 'Associer', onPress: () => onSave(first, last) },
      ]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <Pressable style={styles.backdrop} onPress={onCancel} />
        <View style={styles.content}>
          <Text style={styles.title}>Associer un vrai nom</Text>
          <Text style={styles.subtitle}>
            {pseudo} — le nom reste sur ce téléphone.
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Prénom"
            placeholderTextColor={theme.colors.textTertiary}
            value={firstName}
            onChangeText={setFirstName}
            autoFocus
            autoCapitalize="words"
            returnKeyType="next"
          />
          <TextInput
            style={styles.input}
            placeholder="Nom"
            placeholderTextColor={theme.colors.textTertiary}
            value={lastName}
            onChangeText={setLastName}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={handleSave}
          />

          <View style={styles.actions}>
            <Pressable style={styles.cancelButton} onPress={onCancel}>
              <Text style={styles.cancelText}>Annuler</Text>
            </Pressable>
            <Pressable
              style={[styles.confirmButton, !ready && styles.disabled]}
              onPress={handleSave}
              disabled={!ready}
            >
              <Text style={styles.confirmText}>Associer</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  content: {
    width: '85%',
    maxWidth: 400,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    ...theme.shadows.lg,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: theme.colors.text,
    marginBottom: theme.spacing.xs,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
    textAlign: 'center',
  },
  input: {
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    fontSize: 16,
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: theme.spacing.md },
  cancelButton: {
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.md,
  },
  cancelText: { color: theme.colors.textSecondary, fontSize: 16, fontWeight: '500' },
  confirmButton: {
    backgroundColor: theme.colors.participation,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.radius.md,
    minWidth: 100,
    alignItems: 'center',
  },
  confirmText: { color: theme.colors.textInverse, fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
