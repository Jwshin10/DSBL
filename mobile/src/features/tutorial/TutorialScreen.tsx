import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tuning } from '@/core/tuning';
import { tutorialProgress, tutorialSteps, type TutorialStep, type TutorialStepID } from '@/core/tutorial';
import { useFriends } from '@/features/hooks';
import { strings } from '@/strings';
import { Button, PIXEL, space, T, useTheme } from '@/ui';
import { formatDistance } from '@/ui/format';

import { Cover } from './Cover';
import { useLeaveTutorial } from './leaveTutorial';
import { pages } from './pages';
import { Stage } from './Stage';

const s = strings.tutorial;
/** Room for a title and four lines, the most a step has, so the buttons don't move from step to step. */
const WORDS = 132;

function wordsOf(id: TutorialStepID): { title: string; body: string } {
  const { title, body } = s.steps[id];
  return {
    title,
    body: typeof body === 'string' ? body : body(formatDistance(tuning.viewRadius), formatDistance(tuning.unlockRadius)),
  };
}

/** The tour for new users: a page of the app at the top, and below it what the lit part does. */
export function TutorialScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const leave = useLeaveTutorial();
  const { configured } = useFriends();
  // As it was at the start, so the tour can't change under way.
  const [steps] = useState(() => tutorialSteps(configured));
  const [at, setAt] = useState(0);
  const step = steps[at]!;
  const last = at === steps.length - 1;
  const { title, body } = wordsOf(step.id);
  const next = () => (last ? leave() : setAt(at + 1));

  // VoiceOver stays on the button that was tapped. The first step it reads by itself.
  const told = useRef(step.id);
  useEffect(() => {
    if (told.current === step.id) return;
    told.current = step.id;
    AccessibilityInfo.announceForAccessibility(`${title}. ${body}`);
  }, [body, step.id, title]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background, paddingTop: insets.top }}>
      <View style={styles.top}>
        <T variant="label" style={{ flex: 1 }}>{s.pages[step.page]}</T>
        {/* Its place stays, so the page below doesn't jump on the last step. */}
        {last ? <View style={styles.skip} /> : <Button kind="plain" label={s.skip} onPress={leave} style={styles.skip} />}
      </View>
      <Progress steps={steps} at={at} />
      <View style={[styles.stage, { borderColor: theme.line }]}>
        <Picture step={step} friends={configured} onPressSpot={next} />
      </View>
      <ScrollView
        // From the top again for every step, with very large text.
        key={step.id}
        style={{ flexGrow: 0, flexShrink: 0, maxHeight: height * 0.42 }}
        contentContainerStyle={[styles.words, { minHeight: WORDS * fontScale + 2 * space.m }]}
      >
        <T variant="heading">{title}</T>
        <T dim>{body}</T>
      </ScrollView>
      <View style={[styles.buttons, { paddingBottom: insets.bottom + space.m }]}>
        {at > 0 && <Button style={styles.button} label={s.back} onPress={() => setAt(at - 1)} />}
        <Button
          style={styles.button}
          kind="primary"
          label={at === 0 ? s.start : last ? strings.common.done : strings.common.next}
          onPress={next}
        />
      </View>
    </View>
  );
}

function Picture({ step, friends, onPressSpot }: { step: TutorialStep; friends: boolean; onPressSpot: () => void }) {
  const { page } = step;
  // Drawn once, and not again for each of its steps.
  const drawn = useMemo(() => {
    if (page === 'welcome' || page === 'finish') return null;
    const Page = pages[page];
    return <Page friends={friends} />;
  }, [friends, page]);
  if (page === 'welcome' || page === 'finish') return <Cover page={page} />;
  // Another page starts afresh, so its light doesn't slide in from the one before.
  return (
    <Stage key={page} spot={step.id} onPressSpot={onPressSpot}>
      {drawn}
    </Stage>
  );
}

/** One bar for every page, which fills as its steps go by. */
function Progress({ steps, at }: { steps: readonly TutorialStep[]; at: number }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={s.progress(at + 1, steps.length)}
      style={styles.progress}
    >
      {tutorialProgress(steps, at).map(({ page, seen }) => (
        <View key={page} style={[styles.bar, { borderColor: theme.line }]}>
          <View testID={`seen-${page}`} style={{ width: `${seen * 100}%`, height: '100%', backgroundColor: theme.line }} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingLeft: space.m },
  skip: { minHeight: 50, minWidth: 72 },
  progress: { flexDirection: 'row', gap: space.xs, paddingHorizontal: space.m, paddingBottom: space.s + 4 },
  bar: { flex: 1, height: 8, borderWidth: PIXEL },
  stage: { flex: 1, overflow: 'hidden', borderTopWidth: PIXEL, borderBottomWidth: PIXEL },
  words: { padding: space.m, gap: space.s },
  buttons: { flexDirection: 'row', gap: space.s, paddingHorizontal: space.m },
  button: { flex: 1 },
});
