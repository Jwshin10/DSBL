import { Alert } from 'react-native';

import { setBackup } from '@/services/app';
import type { BackupState } from '@/services/friends';
import { strings } from '@/strings';

const s = strings.settings;

export function askToTurnOn() {
  Alert.alert(s.backUpTitle, s.backUpWarning, [
    { text: strings.common.cancel, style: 'cancel' },
    { text: s.backUpConfirm, onPress: () => setBackup(true) },
  ]);
}

export function askToTurnOff(restoring: boolean) {
  Alert.alert(s.backUpOffTitle, restoring ? `${s.backUpOffBody}\n\n${s.backUpOffRestoring}` : s.backUpOffBody, [
    { text: strings.common.cancel, style: 'cancel' },
    { text: s.backUpOff, style: 'destructive', onPress: () => setBackup(false) },
  ]);
}

/** What to say about the backup right now. `onServer` is how many memories it holds. */
export function backupStatus(backup: BackupState, onServer: number): string[] {
  if (!backup.on) {
    if (backup.removing > 0) return [s.removingBackup(backup.removing)];
    return onServer > 0 ? [`${s.inBackup(onServer)}. ${s.inBackupBody}`] : [];
  }
  const lines: string[] = [];
  const done = backup.total - backup.waiting - backup.tooLarge - backup.unsupported - backup.noRoom;
  if (backup.restoring !== 0) lines.push(s.restoring(backup.restoring));
  lines.push(backup.waiting > 0 ? s.backingUp(done, backup.total) : s.backedUp(done));
  if (backup.tooLarge > 0) lines.push(s.backUpTooLarge(backup.tooLarge));
  if (backup.unsupported > 0) lines.push(s.backUpUnsupported(backup.unsupported));
  if (backup.noRoom > 0) lines.push(s.backUpNoRoom(backup.noRoom));
  return lines;
}
