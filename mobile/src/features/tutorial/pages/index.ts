import type { ComponentType } from 'react';

import type { TutorialPage } from '@/core/tutorial';

import { AddPage } from './AddPage';
import { CapturePage } from './CapturePage';
import { EditorPage } from './EditorPage';
import { FriendsPage } from './FriendsPage';
import { LookPage } from './LookPage';
import { MapPage } from './MapPage';
import { MemoryPage } from './MemoryPage';
import { PlacePage } from './PlacePage';
import { ProfilePage } from './ProfilePage';
import { SavedPage } from './SavedPage';
import { SettingsPage } from './SettingsPage';
import { SuggestionsPage } from './SuggestionsPage';

/** `friends` is false in a version of the app without a server, where nothing about friends shows. */
export type PageProps = { friends: boolean };

/** What the tour shows for each page. The first and last step have a picture of their own. */
export const pages: Record<Exclude<TutorialPage, 'welcome' | 'finish'>, ComponentType<PageProps>> = {
  map: MapPage,
  add: AddPage,
  capture: CapturePage,
  saved: SavedPage,
  editor: EditorPage,
  place: PlacePage,
  look: LookPage,
  memory: MemoryPage,
  suggestions: SuggestionsPage,
  friends: FriendsPage,
  profile: ProfilePage,
  settings: SettingsPage,
};
