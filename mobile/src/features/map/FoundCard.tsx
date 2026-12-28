import { useEffect } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { avatarOf } from '@/core/avatar';
import { findKey, unseenFinds } from '@/core/friends';
import { useData, useFriends, useGate } from '@/features/hooks';
import { settings } from '@/services/app';
import { strings } from '@/strings';
import { Avatar, Card, RoundButton, space, T, useTheme } from '@/ui';

/** Above this text size the words get the card's whole width. */
const LARGE_TEXT = 1.4;

/** Tells the user, once, that a friend got to what they left. One at a time, oldest first. */
export function FoundCard({ top }: { top: number }) {
  const theme = useTheme();
  const { height, fontScale } = useWindowDimensions();
  const { finds } = useFriends();
  const seen = useData(() => settings.get('seenFinds'));
  const { places } = useGate();
  const find = unseenFinds(finds, seen)[0];
  // The user's own name for the place is newer than the server's.
  const own = find && places.find((p) => p.id === find.placeID && !p.friend);
  const message = find ? strings.map.found(find.friend.username, own?.name ?? find.placeName) : null;

  useEffect(() => {
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  if (!find) return null;
  const large = fontScale > LARGE_TEXT;
  // Scrolls rather than covering the whole map at the largest text sizes.
  const words = (
    <ScrollView style={[{ maxHeight: height * 0.3 }, large ? { flexGrow: 0 } : { flex: 1 }]}>
      <T>{message}</T>
    </ScrollView>
  );

  return (
    <View style={[styles.place, { top }]} pointerEvents="box-none">
      <Card>
        <View style={styles.row}>
          <Avatar avatar={avatarOf(find.friend)} />
          {!large && words}
          <RoundButton
            icon="close"
            size={44}
            label={strings.common.close}
            background={theme.raised}
            onPress={() => settings.set('seenFinds', [...settings.get('seenFinds'), findKey(find)])}
          />
        </View>
        {large && words}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: space.m, right: space.m },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m },
});
