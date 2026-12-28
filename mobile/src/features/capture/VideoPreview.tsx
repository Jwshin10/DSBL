import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppActive } from '@/features/hooks';
import { strings } from '@/strings';
import { space, T, useTheme } from '@/ui';
import { formatDuration } from '@/ui/format';

/**
 * The video just recorded, to watch before saving. It starts paused, and stops when the app is left or
 * the save screens are drawn over it (`covered`). If it can't be played, its length stands in.
 */
export function VideoPreview({ uri, durationMs, covered }: { uri: string; durationMs: number; covered: boolean }) {
  const theme = useTheme();
  const active = useAppActive();
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  useEffect(() => {
    if (covered || !active) player.pause();
  }, [active, covered, player]);

  if (status === 'error') {
    return (
      <View style={[styles.frame, styles.fallback, { backgroundColor: theme.raised }]}>
        <T variant="title">{formatDuration(durationMs)}</T>
        <T dim>{strings.look.video}</T>
      </View>
    );
  }
  return (
    <VideoView
      player={player}
      style={styles.frame}
      contentFit="contain"
      nativeControls
      accessibilityLabel={strings.look.video}
    />
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 3 / 4 },
  fallback: { alignItems: 'center', justifyContent: 'center', gap: space.s },
});
