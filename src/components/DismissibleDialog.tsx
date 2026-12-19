import React, { type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Panel, type Palette } from './ui';

export function DismissibleDialog({ c, children, onClose, onRequestClose = onClose, onShow, onLayout, busy = false, overlay }: {
  c: Palette; children: ReactNode; onClose: () => void; onRequestClose?: () => void; onShow?: () => void; onLayout?: (event: LayoutChangeEvent) => void; busy?: boolean; overlay?: ReactNode;
}) {
  return <Modal transparent visible animationType="fade" onRequestClose={onRequestClose} onShow={onShow}>
    <SafeAreaView onLayout={onLayout} style={[s.fill, { backgroundColor: c.overlay }]}>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          <Pressable accessible={false} disabled={busy} onPress={onClose} style={StyleSheet.absoluteFill} />
          <Panel c={c} style={s.panel}>{children}</Panel>
        </ScrollView>
      </KeyboardAvoidingView>
      {overlay}
    </SafeAreaView>
  </Modal>;
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 18 },
  panel: { width: '100%', maxWidth: 440 },
});
