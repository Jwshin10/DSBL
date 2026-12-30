import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, useWindowDimensions, View, type ListViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { oldestFirst } from '@/core/dates';
import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { space, T } from '@/ui';

import { CameraOff } from './CameraOff';
import { MemoryActions } from './MemoryActions';
import { MemoryPage } from './MemoryPage';

const MOSTLY_VISIBLE = { itemVisiblePercentThreshold: 60 };

/** Open memories as full-screen pages, for when the camera isn't available or wanted, oldest first. */
export const Gallery = memo(function Gallery({
  memories, cameraOff,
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
              <MemoryPage
                memory={item}
                active={index === current}
                onZoom={(next) => setZoomed(next ? item.id : null)}
                notice={cameraOff && <CameraOff />}
              >
                <MemoryActions memory={item} onGone={() => undefined} />
              </MemoryPage>
            )}
          </View>
        )}
      />
      {memories.length > 1 && (
        <T
          variant="label"
          color="#fff"
          center
          style={{ position: 'absolute', top: insets.top + space.m + 4, left: 70, right: 70 }}
        >
          {strings.look.page(Math.min(current, memories.length - 1) + 1, memories.length)}
        </T>
      )}
    </View>
  );
});
