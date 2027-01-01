import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { howLongAgo } from '@/core/dates';
import { captionWords, readDoodle } from '@/core/doodle';
import { useAppActive } from '@/features/hooks';
import { clock } from '@/services/app';
import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { darkTheme, RoundButton, space, T } from '@/ui';
import { formatDate } from '@/ui/format';
import { DoodleLayer, DoodlePaper } from '@/ui/pixel/DoodleLayer';
import { ZoomablePhoto } from '@/ui/ZoomablePhoto';

import { CaptionBacking } from './CaptionBacking';
import { HoldPage } from './holdPage';
import { NoteCaption } from './NoteCaption';

/** One open memory, full screen. Only the `active` one plays. */
export function MemoryPage({
  memory, active, onZoom, children, notice,
}: {
  memory: OpenMemory;
  active: boolean;
  onZoom?: (zoomed: boolean) => void;
  children?: React.ReactNode;
  /** Shown under everything else at the bottom, and given room below a long note. */
  notice?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const date = useMemo(() => formatDate(memory.capturedAt, memory.timeZoneID), [memory.capturedAt, memory.timeZoneID]);
  const caption = `${memory.from ? `${strings.look.from(memory.from.username)} · ` : ''}${date} · ${strings.ago(howLongAgo(memory.capturedAt, clock.now()))}`;
  const isNote = memory.kind === 'note';
  const [zoomed, setZoomed] = useState(false);
  // Something drawn over the page from its buttons, so a video should wait.
  const [held, setHeld] = useState(false);
  const drawing = useMemo(() => readDoodle(memory.doodle), [memory.doodle]);
  // The drawing that was hidden, so one that has since been changed shows again.
  const [hidden, setHidden] = useState<string | null>(null);
  const shown = drawing && hidden !== memory.doodle ? drawing : null;
  // Hidden edits aren't read out either.
  const words = captionWords(shown);
  const label = (what: string) => [what, ...(words.length ? [strings.look.textOnPicture(words.join(', '))] : [])].join('. ');
  const dateRow = (
    <View pointerEvents="box-none" style={styles.dateRow}>
      <View style={styles.date}>
        <T variant="label" color={darkTheme.text} style={styles.shadow}>{caption}</T>
        {memory.from && (
          <T variant="small" color={darkTheme.text} style={styles.shadow}>{strings.look.noScreenshots}</T>
        )}
      </View>
      {drawing && (
        <RoundButton
          icon={shown ? 'eyeOff' : 'eye'} size={44} theme={darkTheme} background={darkTheme.raised}
          label={shown ? strings.doodle.hide : strings.doodle.show}
          onPress={() => setHidden(shown ? memory.doodle : null)}
        />
      )}
    </View>
  );
  return (
    <View style={styles.page}>
      {memory.kind === 'photo' && (
        <ZoomablePhoto
          source={memory.mediaUri}
          placeholder={memory.thumbnailUri}
          placeholderContentFit="contain"
          transition={200}
          accessible
          accessibilityLabel={label(`${strings.look.photo}, ${caption}`)}
          overlay={
            // The words are in the photo's label, so they aren't read a second time on their own.
            <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden>
              <DoodleLayer doodle={shown} />
            </View>
          }
          active={active}
          onZoom={(next) => {
            setZoomed(next);
            onZoom?.(next);
          }}
        />
      )}
      {memory.kind === 'video' && memory.mediaUri && (
        <>
          <Video uri={memory.mediaUri} active={active && !held} label={label(strings.look.video)} />
          {/* Lets touches through to the player's controls. */}
          <DoodleLayer doodle={shown} />
        </>
      )}
      {isNote && (
        <ScrollView contentContainerStyle={[styles.note, !!notice && styles.aboveNotice]} style={{ marginTop: insets.top + 60 }}>
          <T style={styles.noteText} color={darkTheme.text}>{memory.note}</T>
          {shown && <DoodlePaper doodle={shown} style={styles.paper} />}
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
        {/* A note memory is on black already. */}
        {isNote ? dateRow : memory.note ? (
          <NoteCaption note={memory.note} active={active}>{dateRow}</NoteCaption>
        ) : (
          <CaptionBacking>{dateRow}</CaptionBacking>
        )}
        <HoldPage.Provider value={setHeld}>{children}</HoldPage.Provider>
        {notice}
      </View>
    </View>
  );
}

function Video({ uri, active, label }: { uri: string; active: boolean; label: string }) {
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
        accessibilityLabel={label}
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
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  date: { flex: 1 },
  paper: { marginTop: space.l },
  shadow: { textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 8 },
  note: { flexGrow: 1, justifyContent: 'center', padding: space.l, paddingBottom: 240 },
  aboveNotice: { paddingBottom: 330 },
  noteText: { fontSize: 24, lineHeight: 33 },
});
