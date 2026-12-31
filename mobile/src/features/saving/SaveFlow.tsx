import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, StyleSheet, View } from 'react-native';

import { plausibleDate } from '@/core/dates';
import type { Person } from '@/core/friends';
import { groupByPlace, roughBy } from '@/core/places';
import { estimateBytes } from '@/core/scan';
import { tuning } from '@/core/tuning';
import { FriendPicker } from '@/features/friends/FriendPicker';
import { useFriends } from '@/features/hooks';
import { clock, gate, geocoder, shareMemory } from '@/services/app';
import { CancelledError, StorageFullError } from '@/services/ports';
import { strings } from '@/strings';
import { Button, Message, Screen, space, T, TopBar, useTheme } from '@/ui';
import { formatBytes } from '@/ui/format';

import { Preview } from './Preview';
import { PlaceNames, type NamedPlace } from './PlaceNames';
import { needsDate, needsPlace, previewUri, saveDraft, type Draft } from './drafts';
import { Sealed } from './Sealed';
import { WhenStep } from './WhenStep';
import { WhereStep, type Spot } from './WhereStep';

export type SaveOutcome = {
  /** Keys of drafts that became memories. */
  saved: string[];
  /** Keys the user chose to leave out. */
  skipped: string[];
  /** Keys that failed, or that the user carried on without. */
  left: string[];
};

type Stage =
  | { name: 'asking' }
  | { name: 'saving'; index: number; total: number }
  | { name: 'problem'; full: boolean; count: number }
  | {
      name: 'sealed';
      placeIDs: string[];
      /** In the order they were saved. */
      memoryIDs: string[];
      /** How far off the roughest one may be (metres). */
      rough: number | null;
    };

/**
 * Takes drafts to memories: asks for anything missing, warns about big batches, saves one at a
 * time and finishes with the seal. Closing it before saving starts changes nothing.
 */
export function SaveFlow({
  drafts, inline, onFinish, onCancel,
}: {
  drafts: Draft[];
  /** Cover the current screen instead of opening on top of it, for screens that are modal already. */
  inline?: boolean;
  onFinish: (outcome: SaveOutcome) => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const [items, setItems] = useState(drafts);
  const [stage, setStage] = useState<Stage>({ name: 'asking' });
  const outcome = useRef<SaveOutcome>({ saved: [], skipped: [], left: [] });
  const current = useRef<AbortController | null>(null);
  const started = useRef(false);

  const withoutPlace = items.filter(needsPlace);
  const withoutDate = items.filter(needsDate);
  const bytes = estimateBytes(
    items.flatMap((d) => (d.kind === 'note' ? [] : [{ ...d, kind: d.kind }])),
  );
  const [bigIsFine, setBigIsFine] = useState(false);
  const confirmBig = bytes > tuning.bigBatchBytes && !bigIsFine;
  const people = useFriends().overview?.friends ?? [];
  /** Who to share with; null until asked. */
  const [shareWith, setShareWith] = useState<string[] | null>(null);
  const askShare = people.length > 0 && shareWith === null && items.length > 0;
  const ready = withoutPlace.length === 0 && withoutDate.length === 0 && !askShare && !confirmBig;

  const finish = useCallback(() => onFinish(outcome.current), [onFinish]);

  const run = useCallback(async (list: Draft[], friends: string[]) => {
    let full = false;
    let failures = 0;
    let rough: number | null = null;
    const placeIDs = new Set<string>();
    const memoryIDs: string[] = [];
    for (const [index, draft] of list.entries()) {
      setStage({ name: 'saving', index, total: list.length });
      const abort = new AbortController();
      current.current = abort;
      try {
        const { memoryID, placeID } = await saveDraft(draft, abort.signal);
        if (friends.length > 0) shareMemory(memoryID, friends);
        placeIDs.add(placeID);
        memoryIDs.push(memoryID);
        const off = roughBy(draft.locationSource, draft.accuracy);
        if (off !== null) rough = Math.max(rough ?? 0, off);
        outcome.current.saved.push(draft.key);
      } catch (error) {
        outcome.current.left.push(draft.key);
        if (error instanceof StorageFullError) {
          full = true;
          outcome.current.left.push(...list.slice(index + 1).map((d) => d.key));
          break;
        }
        // Carrying on without an item is the user's choice, so it isn't reported as a failure.
        if (!(error instanceof CancelledError)) failures++;
        if (__DEV__ && !(error instanceof CancelledError)) console.warn('Save failed', error);
      }
    }
    current.current = null;
    if (full || failures > 0) {
      setStage({ name: 'problem', full, count: full ? outcome.current.left.length : failures });
    } else if (placeIDs.size > 0) {
      setStage({ name: 'sealed', placeIDs: [...placeIDs], memoryIDs, rough });
    } else finish();
  }, [finish]);

  // Everything is known, so start. Runs once: later changes to `items` don't matter.
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    queueMicrotask(() => (items.length === 0 ? finish() : void run(items, shareWith ?? [])));
  }, [finish, items, ready, run, shareWith]);

  useEffect(() => () => current.current?.abort(), []);

  function pickPlace(spot: Spot, keys: string[]) {
    setItems((all) =>
      all.map((d) =>
        keys.includes(d.key)
          ? { ...d, at: spot.at, locationSource: spot.source, accuracy: spot.accuracy }
          : d,
      ),
    );
  }

  function skip(keys: string[]) {
    outcome.current.skipped.push(...keys);
    setItems((all) => all.filter((d) => !keys.includes(d.key)));
  }

  function content() {
    if (stage.name === 'asking' && withoutPlace.length > 0) {
      return (
        <AskWhere key={withoutPlace[0]!.key} drafts={withoutPlace} onPick={pickPlace} onSkip={skip} onClose={onCancel} />
      );
    }
    if (stage.name === 'asking' && withoutDate.length > 0) {
      const known = items.find((d) => plausibleDate(d.capturedAt, clock.now()));
      return (
        <WhenStep
          body={strings.when.missing}
          initial={known?.capturedAt ?? null}
          onPick={(at) =>
            setItems((all) => all.map((d) => (needsDate(d) ? { ...d, capturedAt: at } : d)))
          }
          onClose={onCancel}
        />
      );
    }
    if (stage.name === 'asking' && askShare) {
      return (
        <AskShare
          people={people}
          drafts={items}
          onPick={(friends, names) => {
            setItems((all) => all.map((d) => ({ ...d, placeName: names.get(d.key) })));
            setShareWith(friends);
          }}
          onClose={onCancel}
        />
      );
    }
    if (stage.name === 'asking' && confirmBig) {
      return (
        <Screen center>
          <Message title={strings.saving.bigTitle(formatBytes(bytes))} body={strings.saving.bigBody}>
            <Button kind="primary" label={strings.saving.bigYes} onPress={() => setBigIsFine(true)} />
            <Button label={strings.common.cancel} onPress={onCancel} />
          </Message>
        </Screen>
      );
    }
    if (stage.name === 'problem') {
      return (
        <Screen center>
          <Message
            title={stage.full ? strings.saving.fullTitle : strings.saving.failedTitle(stage.count)}
            body={stage.full ? strings.saving.fullBody : strings.saving.failedBody}
          >
            <Button kind="primary" label={strings.common.done} onPress={finish} />
          </Message>
        </Screen>
      );
    }
    if (stage.name === 'sealed') {
      return <Sealed placeIDs={stage.placeIDs} memoryIDs={stage.memoryIDs} rough={stage.rough} onDone={finish} />;
    }
    return (
      <Progress
        key={stage.name === 'saving' ? stage.index : 'start'}
        text={stage.name === 'saving' ? strings.saving.progress(stage.index + 1, stage.total) : ''}
        onCarryOn={() => current.current?.abort()}
      />
    );
  }

  if (inline) {
    return <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]}>{content()}</View>;
  }
  return (
    <Modal visible animationType="slide" onRequestClose={stage.name === 'asking' ? onCancel : undefined}>
      <View style={{ flex: 1, backgroundColor: theme.background }}>{content()}</View>
    </Modal>
  );
}

function AskShare({
  people, drafts, onPick, onClose,
}: {
  people: Person[];
  drafts: Draft[];
  /** `names` has the place name the user typed, for each draft that goes there. */
  onPick: (people: string[], names: ReadonlyMap<string, string>) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const places = usePlaceNames(drafts);
  return (
    <View style={{ flex: 1 }}>
      <TopBar title={strings.share.title} onClose={onClose} />
      <Screen
        footer={
          <Button
            kind="primary"
            label={chosen.length > 0 ? strings.share.save(chosen.length) : strings.share.justMe}
            onPress={() => onPick(chosen, places.typed)}
          />
        }
      >
        <T dim>{strings.share.body(drafts.length)}</T>
        <FriendPicker people={people} chosen={chosen} onChange={setChosen} />
        <PlaceNames places={places.list} shared={chosen.length > 0} onRename={places.rename} />
      </Screen>
    </View>
  );
}

/** The places these drafts will be saved to, by name. */
function usePlaceNames(drafts: Draft[]) {
  const [spots] = useState(() => {
    const own = gate.getSnapshot().places.filter((p) => !p.friend);
    return groupByPlace(own.map((p) => ({ ...p.coordinate, name: p.name })), drafts);
  });
  /** Names of new spots, by their first draft. Missing while being looked up. */
  const [found, setFound] = useState<ReadonlyMap<string, string | null>>(new Map());
  const [typed, setTyped] = useState<ReadonlyMap<string, string>>(new Map());

  useEffect(() => {
    let current = true;
    void (async () => {
      // One at a time, as Apple limits how often we may ask.
      for (const spot of spots) {
        if (spot.place) continue;
        const area = await geocoder.describe(spot.at);
        if (!current) return;
        setFound((all) => new Map(all).set(spot.drafts[0]!.key, area?.name ?? null));
      }
    })();
    return () => {
      current = false;
    };
  }, [spots]);

  return {
    typed,
    list: spots.map((spot): NamedPlace => {
      const first = spot.drafts[0]!;
      return {
        key: first.key,
        name: typed.get(first.key) ?? (spot.place ? spot.place.name : found.get(first.key)),
        date: first.capturedAt!,
      };
    }),
    rename(keys: string[], name: string) {
      const renamed = spots.filter((s) => keys.includes(s.drafts[0]!.key)).flatMap((s) => s.drafts);
      setTyped((all) => new Map([...all, ...renamed.map((d) => [d.key, name] as const)]));
    },
  };
}

function AskWhere({
  drafts, onPick, onSkip, onClose,
}: {
  drafts: Draft[];
  onPick: (spot: Spot, keys: string[]) => void;
  onSkip: (keys: string[]) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [all, setAll] = useState(true);
  const asked = all ? drafts : drafts.slice(0, 1);
  const keys = asked.map((d) => d.key);
  return (
    <WhereStep
      body={drafts.length > 1 ? strings.where.many(drafts.length) : undefined}
      capturedAt={asked[0]!.capturedAt}
      onPick={(spot) => onPick(spot, keys)}
      onSkip={() => onSkip(keys)}
      skipLabel={asked.length > 1 ? strings.where.skipMany : strings.where.skip}
      onClose={onClose}
    >
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={asked}
        keyExtractor={(d) => d.key}
        // There can be hundreds, and only those near the screen are worth making.
        initialNumToRender={5}
        windowSize={5}
        renderItem={({ item: d }) => (
          <Preview
            uri={previewUri(d)}
            kind={d.kind === 'video' ? 'video' : 'photo'}
            style={{ width: 120, height: 120, borderWidth: 2, borderColor: theme.line, marginRight: space.s }}
          />
        )}
      />
      {drafts.length > 1 && (
        <Button
          kind="plain"
          selected={all}
          icon={all ? 'boxOn' : 'boxOff'}
          label={strings.where.applyAll(drafts.length)}
          onPress={() => setAll(!all)}
        />
      )}
    </WhereStep>
  );
}

function Progress({ text, onCarryOn }: { text: string; onCarryOn: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Screen center>
      <ActivityIndicator size="large" />
      <T center accessibilityLiveRegion="polite">{text}</T>
      {slow && (
        <>
          <T dim center>{strings.saving.slow}</T>
          <Button label={strings.saving.carryOn} onPress={onCarryOn} />
        </>
      )}
    </Screen>
  );
}
