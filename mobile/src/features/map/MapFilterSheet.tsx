import { mapFilters } from '@/core/friends';
import { useData } from '@/features/hooks';
import { settings } from '@/services/app';
import { strings } from '@/strings';
import { Button, Sheet, T } from '@/ui';

const ICONS = { all: 'eye', mine: 'person.fill', friends: 'person.2.fill', none: 'eye.slash' } as const;

/** Whose memories the map shows. */
export function MapFilterSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const current = useData(() => settings.get('mapFilter'));
  return (
    <Sheet visible={visible} onClose={onClose}>
      <T variant="heading">{strings.map.filter}</T>
      <T dim>{strings.map.filterBody}</T>
      {mapFilters.map((filter) => (
        <Button
          key={filter}
          icon={ICONS[filter]}
          label={strings.map.filters[filter]}
          selected={filter === current}
          onPress={() => {
            settings.set('mapFilter', filter);
            onClose();
          }}
        />
      ))}
    </Sheet>
  );
}
