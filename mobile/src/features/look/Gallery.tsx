import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View, type ListViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { oldestFirst } from '@/core/dates';
import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { darkTheme, space, T } from '@/ui';

import { CameraOff } from './CameraOff';
import { CaptionBacking } from './CaptionBacking';
import { MemoryActions } from './MemoryActions';
import { MemoryPage } from './MemoryPage';

const MOSTLY_VISIBLE = { itemVisiblePercentThreshold: 60 };
const nothing = () => undefined;

/** Open memories as full-screen pages, for when the camera isn't available or wanted, oldest first. */
export const Gallery = memo(function Gallery({
  memories, cameraOff, ages,
}: {
  memories: OpenMemory[];
  /** The camera was refused, so each page says so and offers the way to turn it on. */
  cameraOff?: boolean;
  /** Changes when a page's "3 days ago" would, so it is redrawn then. */
  ages?: string;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState(0);
  const [zoomed, setZoomed] = useState<string | null>(null);
  const pages = useMemo(() => oldestFirst(memories), [memories]);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const index = viewableItems[0]?.index;
    if (typeof index === 'number') setCurrent(index);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <FlatList
        data={pages}
        horizontal
        pagingEnabled
        // Dragging a zoomed photo moves around it instead of turning the page.
        scrollEnabled={zoomed === null || zoomed !== pages[current]?.id}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(m) => m.id}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={MOSTLY_VISIBLE}
        initialNumToRender={1}
        windowSize={3}
        renderItem={({ item, index }) => (
          <View style={{ width, height }}>
            {/* The list never drops its first page, so that one lets go of its photo or video here
                once it is as far away as any other page would be dropped. */}
            {(index > 0 || current <= 1 || current >= pages.length) && (
              <Page memory={item} active={index === current} cameraOff={cameraOff} ages={ages} onZoomed={setZoomed} />
            )}
          </View>
        )}
      />
      {memories.length > 1 && (
        <View pointerEvents="none" style={[styles.counter, { top: insets.top + space.s }]}>
          <CaptionBacking>
            <T variant="label" color={darkTheme.text} center>
              {strings.look.page(Math.min(current, memories.length - 1) + 1, memories.length)}
            </T>
          </CaptionBacking>
        </View>
      )}
    </View>
  );
});

/** On its own, so turning the page or zooming redraws only the pages it changes. */
const Page = memo(function Page({
  memory, active, cameraOff, onZoomed,
}: {
  memory: OpenMemory;
  active: boolean;
  cameraOff?: boolean;
  ages?: string;
  /** Told which memory is being looked at closely, or null. */
  onZoomed: (id: string | null) => void;
}) {
  return (
    <MemoryPage
      memory={memory}
      active={active}
      onZoom={(next) => onZoomed(next ? memory.id : null)}
      notice={cameraOff && <CameraOff />}
    >
      <MemoryActions memory={memory} onGone={nothing} />
    </MemoryPage>
  );
});

const styles = StyleSheet.create({
  // Between the round buttons, and as high as they are.
  counter: { position: 'absolute', left: 70, right: 70, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
