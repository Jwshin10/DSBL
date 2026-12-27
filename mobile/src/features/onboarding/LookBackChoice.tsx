import type { LookBack } from '@/core/scan';
import { strings } from '@/strings';
import { Button } from '@/ui';

export const LOOK_BACKS: LookBack[] = ['new', 'month', 'year', 'everything'];

export function LookBackChoice({ value, onChange }: { value: LookBack | null; onChange: (v: LookBack) => void }) {
  return LOOK_BACKS.map((option) => (
    <Button
      key={option}
      icon={value === option ? 'largecircle.fill.circle' : 'circle'}
      label={strings.onboarding.lookBack[option]}
      selected={value === option}
      style={{ justifyContent: 'flex-start' }}
      onPress={() => onChange(option)}
    />
  ));
}
