import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { validCoordinate } from '@/core/geo';
import { groupMoments } from '@/core/moments';
import { tuning } from '@/core/tuning';
import { scanner } from '@/services/app';
import { strings } from '@/strings';
import { Button, Message, T } from '@/ui';

import { MomentList } from './MomentList';
import { useOldPhotosAt } from './oldPhotos';

/** Past visits to where the user was standing when they opened this. */
export function OldPhotosScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ latitude: string; longitude: string }>();
  const at = validCoordinate(Number(params.latitude), Number(params.longitude));
  const assets = useOldPhotosAt(at);
  const visits = useMemo(() => groupMoments(assets), [assets]);
  const [limit, setLimit] = useState<number>(tuning.visitsShown);

  // Some may have been deleted from Photos since they were found.
  const [first] = useState(() => assets.map((a) => a.assetID));
  useEffect(() => {
    scanner.check(first).catch(() => undefined);
  }, [first]);

  return (
    <MomentList
      moments={visits.slice(0, limit)}
      preselect
      header={visits.length > 0 && <T dim>{strings.oldPhotos.hint}</T>}
      footer={
        visits.length > limit && (
          <Button label={strings.oldPhotos.more(visits.length - limit)} onPress={() => setLimit(limit + tuning.visitsShown)} />
        )
      }
      empty={
        <Message title={strings.oldPhotos.empty} body={strings.oldPhotos.emptyBody}>
          <Button kind="primary" label={strings.common.done} onPress={() => router.back()} />
        </Message>
      }
    />
  );
}
