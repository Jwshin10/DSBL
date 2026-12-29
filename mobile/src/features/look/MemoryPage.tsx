import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { howLongAgo } from '@/core/dates';
import { useAppActive } from '@/features/hooks';
import { clock } from '@/services/app';
import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { darkTheme, space, T } from '@/ui';
import { formatDate } from '@/ui/format';
import { ZoomablePhoto } from '@/ui/ZoomablePhoto';

import { NoteCaption } from './NoteCaption';

/** One open memory, full screen. Only the `active` one plays. */
export function MemoryPage({
  memory, active, onZoom, children,
}: {
  memory: OpenMemory;
  active: boolean;
  onZoom?: (zoomed: boolean) => void;
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const date = useMemo(() => formatDate(memory.capturedAt, memory.timeZoneID), [memory.capturedAt, memory.timeZoneID]);
  const caption = `${memory.from ? `${strings.look.from(memory.from.username)} · ` : ''}${date} · ${strings.ago(howLongAgo(memory.capturedAt, clock.now()))}`;
  const isNote = memory.kind === 'note';
  const [zoomed, setZoomed] = useState(false);
  return (
    <View style={styles.page}>
      {memory.kind === 'photo' && (
        <ZoomablePhoto
          source={memory.mediaUri}
          placeholder={memory.thumbnailUri}
          placeholderContentFit="contain"
          transition={200}
          accessible
          accessibilityLabel={`${strings.look.photo}, ${caption}`}
          active={active}
          onZoom={(next) => {
            setZoomed(next);
            onZoom?.(next);
          }}
        />
      )}
      {memory.kind === 'video' && memory.mediaUri && <Video uri={memory.mediaUri} active={active} />}
      {isNote && (
        <ScrollView contentContainerStyle={styles.note} style={{ marginTop: insets.top + 60 }}>
          <T style={styles.noteText} color={darkTheme.text}>{memory.note}</T>
        </ScrollView>
      )}
      <View
        pointerEvents="box-none"
        style={[
          styles.caption,
          { paddingBottom: insets.bottom + space.m },
          // Leave the player's own controls free.
          memory.kind === 'video' && styles.aboveControls,
          // Out of the way of a photo being looked at closely, without forgetting its state.
          zoomed && styles.hidden,
        ]}
      >
        {!isNote && memory.note && <NoteCaption note={memory.note} active={active} />}
        <T variant="label" color={darkTheme.text} style={styles.shadow}>{caption}</T>
        {children}
      </View>
    </View>
  );
}

function Video({ uri, active }: { uri: string; active: boolean }) {
  const inForeground = useAppActive();
  const playing = active && inForeground;
  const player = useVideoPlayer(uri, (p) => {
    // Sound follows the silent switch: nothing here asks iOS to play through it.
    p.loop = false;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);
  return (
    <>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        nativeControls={active}
        fullscreenOptions={{ enable: false }}
        accessibilityLabel={strings.look.video}
      />
      {status === 'loading' && <ActivityIndicator style={StyleSheet.absoluteFill} color="#fff" />}
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#000' },
  caption: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.l, gap: space.s },
  aboveControls: { bottom: 90 },
  hidden: { display: 'none' },
  shadow: { textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 8 },
  note: { flexGrow: 1, justifyContent: 'center', padding: space.l, paddingBottom: 180 },
  noteText: { fontSize: 24, lineHeight: 33 },
});
