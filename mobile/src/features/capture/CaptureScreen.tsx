import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePinchGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { nextFlash, zoomBy, zoomPercent, zoomStep, type Flash } from '@/core/camera';
import { roughBy } from '@/core/places';
import { tuning } from '@/core/tuning';
import type { Fix } from '@/core/types';
import { MemoryEditor } from '@/features/editor/MemoryEditor';
import { useAppActive, useAskForLocation } from '@/features/hooks';
import { CaptionBacking } from '@/features/look/CaptionBacking';
import type { Draft } from '@/features/saving/drafts';
import { SaveFlow, type SaveOutcome } from '@/features/saving/SaveFlow';
import { useSteady } from '@/features/useSteady';
import { clock } from '@/services/app';
import { aimAvailable, trueHeading, watchAim, type AimReading } from '@/services/native/aim';
import { location } from '@/services/native/location';
import { makeID, openPhoneSettings } from '@/services/native/system';
import { strings } from '@/strings';
import { Button, darkTheme, Input, Message, PixelBox, PixelDisc, PixelFrame, paperTheme, RoundButton, Screen, space, T, useTheme } from '@/ui';
import { formatDistance, formatDuration } from '@/ui/format';
import { DoodleLayer } from '@/ui/pixel/DoodleLayer';

import { VideoPreview } from './VideoPreview';

type Mode = 'photo' | 'video' | 'note';
type Facing = 'back' | 'front';

const FLIP_SIZE = 56;
const SHUTTER = 80;
const SHUTTER_INNER = 56;
const RED = '#D9604C';

/** Making a memory on the spot, with the current time, location and direction. */
export function CaptureScreen() {
  const { mode = 'photo' } = useLocalSearchParams<{ mode?: Mode }>();
  const router = useRouter();
  const [taken, setTaken] = useState<Draft | null>(null);
  const [saving, setSaving] = useState<Draft[] | null>(null);
  // Held here so a retake in a dark room keeps it.
  const [flash, setFlash] = useState<Flash>('off');
  const [facing, setFacing] = useState<Facing>('back');

  // So "I'm here now" and the current location work when this is the first thing used.
  useAskForLocation();

  const onFinish = useCallback(
    ({ saved, skipped }: SaveOutcome) => {
      setSaving(null);
      // After a failure the capture is still here to try again.
      if (saved.length > 0 || skipped.length > 0) router.dismissAll();
    },
    [router],
  );

  return (
    <View style={{ flex: 1 }}>
      {mode === 'note' ? (
        <NoteForm onSave={(d) => setSaving([d])} onClose={() => router.back()} />
      ) : taken ? (
        <Review
          draft={taken}
          covered={saving !== null}
          onEdit={(edit) => setTaken({ ...taken, ...edit })}
          onRetake={() => setTaken(null)}
          onSave={() => setSaving([taken])}
        />
      ) : (
        <Camera
          // Starts afresh for the other mode: ready, zoom and the wait for the microphone.
          key={mode}
          mode={mode}
          onMode={(next) => {
            // "On" is a constant light in video, which shouldn't come on by surprise.
            setFlash('off');
            router.setParams({ mode: next });
          }}
          facing={facing}
          onFacing={setFacing}
          flash={flash}
          onFlash={setFlash}
          onTaken={setTaken}
          onClose={() => router.back()}
        />
      )}
      {saving && <SaveFlow inline drafts={saving} onFinish={onFinish} onCancel={() => setSaving(null)} />}
    </View>
  );
}

function draftHere(kind: Mode, fix: Fix | null, extra: Partial<Draft>): Draft {
  return {
    key: makeID(),
    kind,
    assetID: null,
    fileUri: null,
    capturedAt: clock.now(),
    // Without an accurate location the save asks "Where was this?"
    at: fix && { latitude: fix.latitude, longitude: fix.longitude },
    accuracy: fix?.accuracy ?? null,
    locationSource: 'currentLocation',
    heading: null,
    note: null,
    durationMs: null,
    pixelWidth: null,
    pixelHeight: null,
    isCapture: true,
    ...extra,
  };
}

/** Says that the memory may end up off the spot. Saving still works. */
function roughWarning(accuracy: number | null): string | null {
  const metres = roughBy('currentLocation', accuracy);
  return metres === null ? null : strings.capture.rough(formatDistance(metres));
}

function askToDiscard(title: string, discard: () => void) {
  Alert.alert(title, undefined, [
    { text: strings.capture.keep, style: 'cancel' },
    { text: strings.capture.discard, style: 'destructive', onPress: discard },
  ]);
}

function Camera({
  mode, onMode, facing, onFacing, flash, onFlash, onTaken, onClose,
}: {
  mode: 'photo' | 'video';
  onMode: (mode: 'photo' | 'video') => void;
  facing: Facing;
  onFacing: (facing: Facing) => void;
  /** For video, anything but off keeps the light on. */
  flash: Flash;
  onFlash: (flash: Flash) => void;
  onTaken: (d: Draft) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const active = useAppActive();
  const [camera, askForCamera] = useCameraPermissions();
  const [microphone, askForMicrophone] = useMicrophonePermissions();
  const view = useRef<CameraView>(null);
  const aim = useRef<AimReading | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recordingSince, setRecordingSince] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(0);
  // Made once: a new config would be sent to the native side again, on every step of a pinch.
  const [pinchConfig] = useState(() => ({
    testID: 'camera-pinch',
    // Sets state, so not on the UI thread.
    runOnJS: true,
    onUpdate: (e: { scaleChange: number }) => setZoom((current) => zoomBy(current, e.scaleChange)),
  }));
  const pinch = usePinchGesture(pinchConfig);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    void aimAvailable().then((ok) => {
      if (ok && !gone) stop = watchAim((reading) => (aim.current = reading));
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, []);

  useEffect(() => {
    if (mode === 'video' && camera?.granted && microphone?.status === 'undetermined') void askForMicrophone();
  }, [askForMicrophone, camera?.granted, microphone?.status, mode]);

  // The camera library applies "which camera", "running" and "light" in no set order and never retries
  // the light. So it is sent off, then on a moment after the camera is ready for it.
  const wantsLight = mode === 'video' && facing === 'back' && flash !== 'off' && active && ready;
  const [lightDue, setLightDue] = useState(false);
  useEffect(() => {
    if (!wantsLight) return;
    const timer = setTimeout(() => setLightDue(true), tuning.torchDelay);
    return () => {
      clearTimeout(timer);
      setLightDue(false);
    };
  }, [wantsLight]);

  // The front camera faces the other way, so its direction isn't what the picture shows.
  const heading = () => (facing === 'back' ? trueHeading(aim.current) : null);

  async function takePhoto() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const fix = location.currentFix();
    const direction = heading();
    try {
      const picture = await view.current!.takePictureAsync({
        quality: 1,
        exif: true,
        // Kept when the photo is also saved to Photos.
        additionalExif: {
          ...(fix && { GPSLatitude: fix.latitude, GPSLongitude: fix.longitude }),
          ...(direction !== null && { GPSImgDirection: direction, GPSImgDirectionRef: 'T' }),
        },
      });
      onTaken(
        draftHere('photo', fix, {
          fileUri: picture.uri, heading: direction, pixelWidth: picture.width, pixelHeight: picture.height,
        }),
      );
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  async function record() {
    if (recordingSince !== null) return view.current?.stopRecording();
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const fix = location.currentFix();
    const direction = heading();
    const startedAt = clock.now();
    setRecordingSince(startedAt);
    void Haptics.impactAsync();
    try {
      const video = await view.current!.recordAsync({ maxDuration: tuning.maxVideoSeconds });
      if (!video) throw new Error('Nothing was recorded');
      onTaken(
        draftHere('video', fix, {
          fileUri: video.uri, heading: direction, capturedAt: startedAt, durationMs: clock.now() - startedAt,
        }),
      );
    } catch {
      setFailed(true);
      setRecordingSince(null);
      setBusy(false);
    }
  }

  // The front camera has no light, and flipping to it keeps the choice for the back one.
  const back = facing === 'back';
  // The same ones throughout, so the buttons aren't drawn again on every step of a pinch.
  const on = useSteady({
    close: () => (recordingSince === null ? onClose() : askToDiscard(strings.capture.discardVideo, onClose)),
    flash: () => onFlash(nextFlash(flash, mode)),
    shutter: () => void (mode === 'photo' ? takePhoto() : record()),
    mode: onMode,
    flip: () => {
      onFacing(back ? 'front' : 'back');
      setZoom(0);
    },
  });

  if (!camera) return <View style={styles.camera} />;
  if (!camera.granted) {
    return (
      <Screen center>
        <Message
          title={strings.capture.cameraTitle}
          body={camera.canAskAgain ? strings.capture.cameraBody : strings.capture.cameraDenied}
        >
          {camera.canAskAgain ? (
            <Button kind="primary" icon="camera" label={strings.capture.allowCamera} onPress={() => void askForCamera()} />
          ) : (
            <>
              <Button icon="note" label={strings.add.note} onPress={() => router.replace('/capture?mode=note')} />
              <Button icon="photos" label={strings.add.fromPhotos} onPress={() => router.replace('/add')} />
              <Button label={strings.common.openSettings} onPress={openPhoneSettings} />
            </>
          )}
          <Button kind="plain" label={strings.common.cancel} onPress={onClose} />
        </Message>
      </Screen>
    );
  }
  const muted = mode === 'video' && !microphone?.granted;
  // Wait for the microphone answer: changing sound mid-session restarts the camera.
  if (mode === 'video' && (!microphone || microphone.status === 'undetermined')) return <View style={styles.camera} />;

  const percent = zoomPercent(zoom);

  return (
    <GestureHandlerRootView style={styles.camera}>
      <View style={styles.viewfinder}>
        <CameraView
          ref={view}
          // iOS crops a photo to the shape of this view, so it has the sensor's own. Video isn't cropped.
          style={mode === 'photo' ? styles.preview : StyleSheet.absoluteFill}
          mode={mode === 'video' ? 'video' : 'picture'}
          facing={facing}
          mute={muted}
          active={active}
          zoom={zoom}
          // The app stays upright, so without this a photo taken sideways is saved as a tall one.
          responsiveOrientationWhenOrientationLocked={mode === 'photo'}
          flash={mode === 'photo' && back ? flash : 'off'}
          enableTorch={wantsLight && lightDue}
          onCameraReady={() => setReady(true)}
          onMountError={() => setFailed(true)}
        />
      </View>
      <GestureDetector gesture={pinch}>
        <View
          collapsable={false}
          style={StyleSheet.absoluteFill}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={strings.capture.zoom}
          accessibilityValue={{ text: strings.capture.zoomPercent(percent) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => {
            const direction = e.nativeEvent.actionName === 'increment' ? 1 : -1;
            setZoom((current) => zoomStep(current, direction));
          }}
        />
      </GestureDetector>
      <TopButtons mode={mode} flash={back ? flash : null} recordingSince={recordingSince} on={on} />
      {/* The space around the controls can still be pinched. */}
      <View pointerEvents="box-none" style={[styles.bottom, { bottom: insets.bottom + space.l }]}>
        {percent > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.capture.zoomed(percent)}
            accessibilityHint={strings.capture.resetZoom}
            onPress={() => setZoom(0)}
            style={styles.zoom}
          >
            <PixelFrame fill={darkTheme.surface} line={darkTheme.line} />
            <T variant="label" color={darkTheme.text}>{strings.capture.zoomed(percent)}</T>
          </Pressable>
        )}
        {(failed || muted) && (
          <View pointerEvents="none">
            <CaptionBacking>
              {failed && <T color={darkTheme.text} center accessibilityLiveRegion="polite">{strings.capture.failed}</T>}
              {muted && <T color={darkTheme.text} center accessibilityLiveRegion="polite">{strings.capture.microphoneDenied}</T>}
            </CaptionBacking>
          </View>
        )}
        <LowerButtons mode={mode} ready={ready} busy={busy} recording={recordingSince !== null} on={on} />
      </View>
    </GestureHandlerRootView>
  );
}

/** Close and the light, with the time in between while recording. */
const TopButtons = memo(function TopButtons({
  mode, flash, recordingSince, on,
}: {
  mode: 'photo' | 'video';
  /** Null while the camera in use has no light. */
  flash: Flash | null;
  recordingSince: number | null;
  on: Record<'close' | 'flash', () => void>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.top, { top: insets.top + space.s }]}>
      <RoundButton icon="close" size={44} theme={darkTheme} background={darkTheme.raised} label={strings.common.close}
        onPress={on.close}
      />
      {recordingSince !== null && <Elapsed since={recordingSince} />}
      {flash ? (
        <RoundButton
          icon={flash === 'off' ? 'flashOff' : mode === 'photo' && flash === 'auto' ? 'flashAuto' : 'flashOn'}
          size={44} theme={darkTheme} background={darkTheme.raised}
          label={mode === 'photo' ? strings.capture.flash[flash] : strings.capture.light[flash === 'off' ? 'off' : 'on']}
          onPress={on.flash}
        />
      ) : (
        // As wide as the close button, so the time stays centred.
        <View style={{ width: 44 }} />
      )}
    </View>
  );
});

/** The modes, the shutter and the switch to the other camera. */
const LowerButtons = memo(function LowerButtons({
  mode, ready, busy, recording, on,
}: {
  mode: 'photo' | 'video';
  ready: boolean;
  busy: boolean;
  recording: boolean;
  on: Record<'shutter' | 'flip', () => void> & { mode: (mode: 'photo' | 'video') => void };
}) {
  return (
    <>
      {!busy && (
        <View style={styles.modes}>
          {(['photo', 'video'] as const).map((choice) => (
            <Button
              key={choice}
              label={strings.capture.modes[choice]}
              theme={darkTheme}
              selected={mode === choice}
              onPress={() => {
                if (choice !== mode) on.mode(choice);
              }}
              style={styles.mode}
            />
          ))}
        </View>
      )}
      <View style={styles.controls}>
        {/* As wide as the switch button, so the shutter stays centred. */}
        <View style={{ width: FLIP_SIZE }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            mode === 'photo' ? strings.capture.takePhoto : recording ? strings.capture.stop : strings.capture.record
          }
          disabled={!ready || (busy && !recording)}
          onPress={on.shutter}
          style={({ pressed }) => [styles.shutter, { opacity: !ready || pressed ? 0.6 : 1 }]}
        >
          <PixelDisc size={SHUTTER} fill={paperTheme.surface} line={paperTheme.line} shade={paperTheme.shade} />
          {recording ? (
            <PixelBox fill={RED} line={paperTheme.line} style={{ width: 32, height: 32 }} />
          ) : (
            <View style={{ width: SHUTTER_INNER, height: SHUTTER_INNER }}>
              <PixelDisc size={SHUTTER_INNER} fill={mode === 'video' ? RED : paperTheme.raised} line={paperTheme.line} />
            </View>
          )}
        </Pressable>
        <RoundButton
          icon="flip" size={FLIP_SIZE} theme={darkTheme} background={darkTheme.raised}
          label={strings.capture.flip} disabled={busy}
          onPress={on.flip}
        />
      </View>
    </>
  );
});

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(clock.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return (
    <View style={styles.elapsed}>
      <PixelFrame fill={darkTheme.surface} line={darkTheme.line} />
      <View style={styles.recording} />
      <T variant="label" color={darkTheme.text} style={{ fontVariant: ['tabular-nums'] }}>
        {formatDuration(now - since)} / {formatDuration(tuning.maxVideoSeconds * 1000)}
      </T>
    </View>
  );
}

function Review({
  draft, covered, onEdit, onRetake, onSave,
}: {
  draft: Draft;
  covered: boolean;
  onEdit: (edit: Pick<Draft, 'note' | 'doodle'>) => void;
  onRetake: () => void;
  onSave: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const rough = roughWarning(draft.accuracy);
  const [editing, setEditing] = useState(false);
  return (
    <Screen
      footer={
        <>
          <Button kind="primary" label={strings.common.save} onPress={onSave} />
          {draft.kind === 'photo' && <Button icon="pencil" label={strings.capture.editPhoto} onPress={() => setEditing(true)} />}
          <Button kind="plain" label={strings.capture.retake}
            onPress={() => {
              if (draft.kind === 'video') askToDiscard(strings.capture.discardVideo, onRetake);
              else if (draft.note || draft.doodle) askToDiscard(strings.doodle.discard, onRetake);
              else onRetake();
            }}
          />
        </>
      }
    >
      <View style={{ height: insets.top }} />
      <PixelBox fill={theme.surface} line={theme.line} style={styles.print}>
        {/* Both are shown whole, as when the memory is opened. */}
        {draft.kind === 'photo' ? (
          <View
            testID="review-photo"
            style={[styles.preview, draft.pixelWidth && draft.pixelHeight ? { aspectRatio: draft.pixelWidth / draft.pixelHeight } : null]}
          >
            <Image source={draft.fileUri} contentFit="contain" style={StyleSheet.absoluteFill} accessibilityLabel={strings.look.photo} />
            <DoodleLayer doodle={draft.doodle ?? null} fit="contain" />
          </View>
        ) : (
          <VideoPreview uri={draft.fileUri!} durationMs={draft.durationMs ?? 0} covered={covered} />
        )}
      </PixelBox>
      {draft.kind === 'photo' && draft.note && <T center>{draft.note}</T>}
      {rough && <T variant="small" dim>{rough}</T>}
      {editing && (
        <MemoryEditor
          memory={{
            kind: draft.kind, note: draft.note, doodle: draft.doodle ?? null,
            mediaUri: draft.fileUri, thumbnailUri: null,
          }}
          onDone={(edit) => {
            setEditing(false);
            onEdit(edit);
          }}
          onCancel={() => setEditing(false)}
        />
      )}
    </Screen>
  );
}

function NoteForm({ onSave, onClose }: { onSave: (d: Draft) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState('');
  // A note is placed when it is saved, so this follows the location until then.
  const rough = useSyncExternalStore(location.onFix, () => roughWarning(location.currentFix()?.accuracy ?? null));
  return (
    <Screen
      footer={
        <>
          <Button
            kind="primary"
            label={strings.common.save}
            disabled={!note.trim()}
            onPress={() => onSave(draftHere('note', location.currentFix(), { note: note.trim() }))}
          />
          <Button kind="plain" label={strings.common.cancel}
            onPress={() => {
              if (note.trim()) askToDiscard(strings.capture.discardNote, onClose);
              else onClose();
            }}
          />
        </>
      }
    >
      <View style={{ height: insets.top }} />
      <T variant="title">{strings.capture.noteTitle}</T>
      <Input
        autoFocus
        multiline
        maxLength={tuning.noteMaxLength}
        style={{ minHeight: 180, textAlignVertical: 'top' }}
        value={note}
        onChangeText={setNote}
        placeholder={strings.capture.notePlaceholder}
        accessibilityLabel={strings.capture.noteTitle}
      />
      {rough && <T variant="small" dim>{rough}</T>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  camera: { flex: 1, backgroundColor: '#000' },
  viewfinder: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
  top: { position: 'absolute', left: space.m, right: space.m, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bottom: { position: 'absolute', left: space.m, right: space.m, alignItems: 'center', gap: space.m },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  modes: { flexDirection: 'row', gap: space.s },
  mode: { width: 128 },
  zoom: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  shutter: { width: SHUTTER, height: SHUTTER, alignItems: 'center', justifyContent: 'center' },
  elapsed: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: 12, paddingVertical: 6 },
  recording: { width: 8, height: 8, backgroundColor: RED },
  print: { padding: 12, paddingBottom: 36 },
  preview: { width: '100%', aspectRatio: 3 / 4 },
});
