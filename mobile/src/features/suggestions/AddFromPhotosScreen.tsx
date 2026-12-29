import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, View } from 'react-native';

import { exifCoordinate, exifDate, exifHeading, type Exif } from '@/core/exif';
import { tuning } from '@/core/tuning';
import type { Coordinate } from '@/core/types';
import { DoodleStrip, type Drawable } from '@/features/doodle/DoodleButton';
import { previewUri, type Draft } from '@/features/saving/drafts';
import { SaveFlow, type SaveOutcome } from '@/features/saving/SaveFlow';
import { WhenStep } from '@/features/saving/WhenStep';
import { makeID } from '@/services/native/system';
import { normalizeAssetID } from '@/services/native/photos';
import { photos } from '@/services/app';
import { strings } from '@/strings';
import { Button, Input, Message, Screen, space, T } from '@/ui';
import { formatDateTime } from '@/ui/format';

import { Tile, toggled, withDoodle } from './MomentCard';

/** The system picker, which needs no permission. Works even when access to Photos is denied. */
export function AddFromPhotosScreen() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState('');
  const [doodles, setDoodles] = useState<ReadonlyMap<string, string>>(new Map());
  const [saving, setSaving] = useState<Draft[] | null>(null);
  const [dating, setDating] = useState(false);
  const opened = useRef(false);
  const tiles = useMemo(
    () => (drafts ?? []).map((d) => ({
      asset: { assetID: d.key, kind: d.kind === 'video' ? 'video' as const : 'photo' as const, durationMs: d.durationMs },
      uri: previewUri(d) ?? undefined,
      missing: d.at === null,
    })),
    [drafts],
  );
  const toggle = useCallback((key: string) => setChosen((keys) => toggled(keys, key)), []);

  const pick = useCallback(async () => {
    setFailed(false);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        orderedSelection: true,
        exif: true,
        quality: 1,
        videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
        shouldDownloadFromNetwork: true,
      });
      if (result.canceled) return router.back();
      const next = await Promise.all(result.assets.map(toDraft));
      setDrafts(next);
      setChosen(new Set(next.map((d) => d.key)));
    } catch {
      setFailed(true);
    }
  }, [router]);

  useEffect(() => {
    // iOS refuses to show the picker while this screen is still sliding in.
    const timer = setTimeout(() => {
      if (opened.current) return;
      opened.current = true;
      void pick();
    }, 450);
    // Left before then, the picker must not open over another screen.
    return () => clearTimeout(timer);
  }, [pick]);

  const onFinish = useCallback(
    ({ saved, left }: SaveOutcome) => {
      setSaving(null);
      if (left.length === 0 || saved.length > 0) router.dismissAll();
    },
    [router],
  );

  if (failed) {
    return (
      <Screen center>
        <Message title={strings.common.somethingWrong}>
          <Button kind="primary" label={strings.add.fromPhotos} onPress={() => void pick()} />
        </Message>
      </Screen>
    );
  }
  if (!drafts) {
    return (
      <Screen center>
        <ActivityIndicator size="large" />
        <T dim center>{strings.add.loading}</T>
      </Screen>
    );
  }

  const picked = drafts.filter((d) => chosen.has(d.key));
  const drawable = picked.flatMap((d): Drawable[] => {
    const uri = previewUri(d);
    return uri ? [{ key: d.key, uri, kind: d.kind === 'video' ? 'video' : 'photo' }] : [];
  });
  const first = drafts.find((d) => d.capturedAt !== null)?.capturedAt ?? null;
  return (
    <Screen
      headerHeight={headerHeight}
      footer={
        <Button
          kind="primary"
          disabled={picked.length === 0}
          label={strings.suggestions.save(picked.length)}
          onPress={() =>
            setSaving(picked.map((d) => ({ ...d, note: note.trim() || null, doodle: doodles.get(d.key) ?? null })))
          }
        />
      }
    >
      <T dim>{first === null ? strings.suggestions.unknownDate : formatDateTime(first)}</T>
      <T dim variant="small">{strings.suggestions.holdHint}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {tiles.map(({ asset, uri, missing }, i) => (
          <Tile
            key={asset.assetID}
            asset={asset}
            uri={uri}
            selected={chosen.has(asset.assetID)}
            missing={missing}
            label={strings.suggestions.item(asset.kind, i + 1, tiles.length, missing)}
            onPress={toggle}
          />
        ))}
      </View>
      <Button kind="plain" icon="calendar" label={strings.suggestions.changeDate} onPress={() => setDating(true)} />
      <DoodleStrip
        items={drawable}
        doodles={doodles}
        onChange={(key, doodle) => setDoodles((all) => withDoodle(all, key, doodle))}
      />
      <Input
        style={{ marginTop: space.s }}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={tuning.noteMaxLength}
        placeholder={strings.suggestions.notePlaceholder}
        accessibilityLabel={strings.suggestions.notePlaceholder}
      />
      {saving && <SaveFlow drafts={saving} onFinish={onFinish} onCancel={() => setSaving(null)} />}
      {/* It has its own title bar, so it covers this screen's. */}
      <Modal visible={dating} animationType="slide" onRequestClose={() => setDating(false)}>
        {dating && (
          <WhenStep
            body={drafts.length > 1 ? strings.when.change : ''}
            initial={first}
            onPick={(at) => {
              setDrafts(
                drafts.map((d) => ({
                  ...d,
                  capturedAt: first === null || d.capturedAt === null ? at : at + (d.capturedAt - first),
                })),
              );
              setDating(false);
            }}
            onClose={() => setDating(false)}
          />
        )}
      </Modal>
    </Screen>
  );
}

async function toDraft(asset: ImagePicker.ImagePickerAsset): Promise<Draft> {
  const exif = asset.exif as Exif | null | undefined;
  const assetID = asset.assetId ? normalizeAssetID(asset.assetId) : null;
  const capturedAt = exifDate(exif);
  const at = exifCoordinate(exif);
  // Only asked when the file doesn't say, so picking many photos doesn't wait on the library.
  const known = assetID && (capturedAt === null || at === null) ? await fromLibrary(assetID) : null;
  return {
    key: assetID ?? makeID(),
    kind: asset.type === 'video' ? 'video' : 'photo',
    assetID,
    fileUri: asset.uri,
    capturedAt: capturedAt ?? known?.capturedAt ?? null,
    at: at ?? known?.at ?? null,
    accuracy: null,
    locationSource: 'photoMetadata',
    heading: exifHeading(exif),
    note: null,
    durationMs: asset.duration ?? null,
    pixelWidth: asset.width,
    pixelHeight: asset.height,
    isCapture: false,
  };
}

/** Videos carry little metadata of their own, but the library knows more if we have access. */
async function fromLibrary(
  assetID: string,
): Promise<{ at: Coordinate | null; capturedAt: number | null } | null> {
  const access = await photos.access();
  if (access !== 'full' && access !== 'limited') return null;
  try {
    const [at, capturedAt] = await Promise.all([
      photos.location(assetID),
      photos.capturedAt(assetID),
    ]);
    return { at, capturedAt };
  } catch {
    return null;
  }
}
