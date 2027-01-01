import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';

import { Card, space } from '@/ui';

/** The most of the screen's height the card takes, so large text can't cover the map and its buttons. */
const TALLEST = 0.45;

/** The card at the bottom of the map. Its words scroll when there is no room; its actions stay in view. */
export function MapCard({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const { height } = useWindowDimensions();
  return (
    <Card style={{ maxHeight: Math.round(height * TALLEST) }}>
      <ScrollView style={styles.words} contentContainerStyle={styles.content} alwaysBounceVertical={false}>
        {children}
      </ScrollView>
      {actions}
    </Card>
  );
}

const styles = StyleSheet.create({
  words: { flexGrow: 0, flexShrink: 1 },
  content: { gap: space.s + 4 },
});
