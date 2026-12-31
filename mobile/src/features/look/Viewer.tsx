import { memo, useState } from 'react';
import { Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { darkTheme, RoundButton, space } from '@/ui';

import { MemoryActions } from './MemoryActions';
import { MemoryPage } from './MemoryPage';
import { useCaptureBlock } from './useCaptureBlock';

/**
 * One memory brought forward. It holds its own copy, so if the place locks while someone is
 * watching they can finish. Changing it still goes through the gate.
 */
export const Viewer = memo(function Viewer({
  memory: initial, onClose,
}: {
  memory: OpenMemory;
  /** Changes when "3 days ago" would, so the page is redrawn then. */
  age?: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [memory, setMemory] = useState(initial);
  useCaptureBlock(!!memory.from);
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <MemoryPage memory={memory} active>
        <MemoryActions memory={memory} onChanged={(change) => setMemory((m) => ({ ...m, ...change }))} onGone={onClose} />
      </MemoryPage>
      <View style={{ position: 'absolute', top: insets.top + space.s, right: space.m }}>
        <RoundButton
          icon="close" size={44} theme={darkTheme} background={darkTheme.raised}
          label={strings.common.close} onPress={onClose}
        />
      </View>
    </Modal>
  );
});
