import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';

import { previews } from '@/services/native/previews';
import type { PreviewKind } from '@/services/previews';
import { Icon, useTheme } from '@/ui';

/** A small picture of a photo or video that hasn't been saved yet. */
export function Preview({ uri, kind, style }: { uri: string | null; kind: PreviewKind; style: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const [made, setMade] = useState<{ uri: string; preview: string | null } | null>(null);
  const known = uri && previews.ready(uri);
  const done = made !== null && made.uri === uri;
  const preview = known || (done ? made.preview : null);

  // One that would not show isn't asked for again until it is shown again.
  const failed = done && made.preview === null;

  useEffect(() => {
    if (!uri || known || failed) return;
    return previews.request(uri, kind, (result) => setMade({ uri, preview: result }));
  }, [uri, kind, known, failed]);

  return (
    <View style={[{ overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: theme.raised }, style]}>
      {preview ? (
        <Image
          source={preview}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          // A kept file is remade under the same address, so it mustn't also be cached on disk.
          cachePolicy="memory"
          onError={() => {
            if (!uri) return;
            previews.forget(uri);
            setMade({ uri, preview: null });
          }}
        />
      ) : done || !uri ? (
        <Icon name={kind === 'video' ? 'video' : 'photo'} color={theme.secondary} />
      ) : (
        <ActivityIndicator />
      )}
    </View>
  );
}
