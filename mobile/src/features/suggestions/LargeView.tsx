import { useEvent } from 'expo';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppActive } from '@/features/hooks';
import { photos } from '@/services/app';
import { previews } from '@/services/native/previews';
import type { PreviewKind } from '@/services/previews';
import { strings } from '@/strings';
import { darkTheme, RoundButton, space, T } from '@/ui';
import { ZoomablePhoto } from '@/ui/ZoomablePhoto';

/**
 * A photo or video that hasn't been saved yet, full screen. Never for saved memories: those only
 * come through the unlock gate. The library is only read. Mounted only while shown, so what is
 * still loading when it closes is ignored.
 */
export function LargeView({
  uri, kind, label, onClose,
}: {
  /** A library address or a file. */
  uri: string;
  kind: PreviewKind;
  label: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const inLibrary = uri.startsWith('ph://');
  // Shown straight from the library: the video player opens a library address itself.
  const [source, setSource] = useState<string | null>(uri);
  const [wantsFile, setWantsFile] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  // The library hands over a picture only as big as the screen, so zooming fetches the file.
  const [sharp, setSharp] = useState<string | null>(null);
  const askedSharp = useRef(false);
  // The tile's small picture, shown until the real one is there.
  const still = previews.ready(uri);

  useEffect(() => {
    if (!wantsFile) return;
    let open = true;
    photos.file(uri).then(
      (file) => open && setSource(file),
      () => open && setFailed(true),
    );
    return () => void (open = false);
  }, [wantsFile, uri]);

  /** What won't show from the library is tried once more from its file. */
  function onError() {
    if (inLibrary && !wantsFile) {
      // The failed player goes at once, so its error can't count against the file.
      if (kind === 'video') setSource(null);
      setWantsFile(true);
    } else setFailed(true);
  }

  function onZoom(zoomed: boolean) {
    if (!zoomed || askedSharp.current || !source?.startsWith('ph://')) return;
    askedSharp.current = true;
    // Without the file, the picture already there stays.
    photos.file(uri).then(setSharp, () => undefined);
  }

  return (
    <Modal visible onRequestClose={onClose}>
      <View style={styles.page} accessibilityViewIsModal onAccessibilityEscape={onClose}>
        {/* The page is black in light mode too. */}
        <StatusBar style="light" />
        {still && (failed || (kind === 'video' && !loaded)) && (
          <Image source={still} contentFit="contain" style={StyleSheet.absoluteFill} />
        )}
        {!failed && source && kind === 'photo' && (
          <ZoomablePhoto
            // A new view for the second try, so the first one's error can't count against it.
            key={source}
            source={sharp ?? source}
            onZoom={onZoom}
            placeholder={still}
            placeholderContentFit="contain"
            onLoad={() => setLoaded(true)}
            onError={sharp ? () => setSharp(null) : onError}
            accessible
            accessibilityLabel={label}
          />
        )}
        {!failed && source && kind === 'video' && (
          <Video key={source} uri={source} onReady={() => setLoaded(true)} onError={onError} />
        )}
        {!failed && !loaded && (
          <ActivityIndicator
            size="large"
            color={darkTheme.text}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
            accessibilityLabel={strings.suggestions.largeLoading}
          />
        )}
        {failed && (
          <View
            accessibilityLiveRegion="polite"
            style={[styles.failed, { bottom: insets.bottom + space.l }]}
          >
            <T center color={darkTheme.text}>{strings.suggestions.largeFailed}</T>
          </View>
        )}
        <View style={[styles.close, { top: insets.top + space.s }]}>
          <RoundButton icon="close" label={strings.common.close} theme={darkTheme} background={darkTheme.raised} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function Video({ uri, onReady, onError }: { uri: string; onReady: () => void; onError: () => void }) {
  const inForeground = useAppActive();
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  useEffect(() => {
    if (inForeground) player.play();
    else player.pause();
  }, [player, inForeground]);
  useEffect(() => {
    if (status === 'readyToPlay') onReady();
    if (status === 'error') onError();
  }, [status, onReady, onError]);
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls
      fullscreenOptions={{ enable: false }}
      accessibilityLabel={strings.look.video}
    />
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#000' },
  close: { position: 'absolute', right: space.m },
  failed: {
    position: 'absolute', left: space.l, right: space.l, padding: space.m,
    backgroundColor: 'rgba(36,26,23,0.85)',
  },
});
