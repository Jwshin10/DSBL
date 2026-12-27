import type { Ago } from '@/core/dates';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Every word the app shows. Nothing here may describe what is inside a locked place. */
export const strings = {
  appName: 'Linger',

  common: {
    cancel: 'Cancel',
    close: 'Close',
    done: 'Done',
    next: 'Next',
    save: 'Save',
    delete: 'Delete',
    undo: 'Undo',
    openSettings: 'Open iPhone Settings',
    unnamedPlace: 'Unnamed place',
    memories: (n: number) => plural(n, 'memory', 'memories'),
    needsFullBuild: 'This needs a full build of the app. It doesn’t work in Expo Go.',
    somethingWrong: 'Something went wrong',
  },

  ago: ({ unit, count }: Ago) =>
    unit === 'today' ? 'Today' : `${plural(count, unit)} ago`,

  onboarding: {
    pages: [
      {
        title: 'Memories live where they happened',
        body: 'Tie your photos, videos and notes to the places they belong to.',
      },
      {
        title: 'They stay locked until you’re back',
        body: 'To open one, return to the place and hold up your phone. There is no other way in.',
      },
      {
        title: 'Yours alone',
        body: 'No account, no feed, no server. Your memories stay on this iPhone, and the originals in Photos are never touched.',
      },
    ],
    photosTitle: 'Start with photos you already have',
    photosBody:
      'Linger can look through your library for photos and videos, and ask which ones to keep as memories. Nothing is saved without you choosing it.',
    allowPhotos: 'Allow access to Photos',
    withoutPhotos: 'Not now',
    lookBackTitle: 'How far back should it look?',
    lookBack: {
      new: 'Only new photos from now on',
      month: 'The last 30 days',
      year: 'The last year',
      everything: 'Everything',
    },
    start: 'Start',
  },

  map: {
    title: 'Map',
    suggestions: 'Suggestions',
    suggestionsWaiting: (n: number) => `Suggestions, ${plural(n, 'moment')} waiting`,
    add: 'Add a memory',
    settings: 'Settings',
    lookAround: 'Look around',
    openHere: (names: string[]) => (names.length === 1 ? names[0]! : `${names.length} places are open`),
    openHint: 'Something is here.',
    away: (distance: string) => `${distance} away`,
    nearly: (distance: string) => `Nearly there. ${distance} to go.`,
    nearest: 'Nearest place',
    emptyTitle: 'No memories yet',
    emptyBody: 'Save one here, or pick from your photos.',
    findingTitle: 'Finding your location',
    findingBody: 'This can take a few seconds.',
    inaccurateTitle: 'Your location isn’t accurate enough',
    inaccurateBody: 'Try moving outside, or away from tall buildings.',
    approximateTitle: 'Precise Location is off',
    approximateBody: 'Memories open within a few steps of where they happened, so Linger needs your exact location.',
    askTitle: 'Where are you?',
    askBody: 'Linger uses your location to open memories when you’re back where they happened.',
    allowLocation: 'Allow location',
    deniedTitle: 'Location is off',
    deniedBody: 'You can still save memories, but none can open until Linger can use your location.',
    returnTitle: 'You’re back',
    you: 'You are here',
    showMe: 'Show where I am',
    pin: (name: string, count: number, open: boolean, distance: string | null) =>
      [name, open ? 'open' : 'locked', plural(count, 'memory', 'memories'), distance && `${distance} away`]
        .filter(Boolean)
        .join(', '),
  },

  place: {
    locked: 'Locked until you’re back',
    open: 'Open',
    rename: 'Rename',
    renameLabel: 'Place name',
    wrongLocation: 'Wrong location?',
    delete: 'Delete place',
    deleteTitle: (name: string) => `Delete ${name}?`,
    deleteBody: (n: number) =>
      `This removes ${plural(n, 'memory', 'memories')} from Linger without opening ${n === 1 ? 'it' : 'them'}. Your originals in Photos are not affected.`,
  },

  arrival: {
    title: 'You left something here.',
    offerTitle: 'Tell me when I’m back',
    offerBody:
      'Linger can notice when you return to a memory, even when it’s closed. This needs notifications and “Always” location. It works fully without them.',
    offerYes: 'Turn on',
    offerNo: 'No thanks',
    needsAlways: 'Choose “Always” for Location in iPhone Settings to be told when you’re back.',
    needsNotifications: 'Turn on notifications in iPhone Settings to be told when you’re back.',
  },

  add: {
    title: 'New memory',
    photo: 'Photo',
    video: 'Video',
    note: 'Note',
    fromPhotos: 'Add from Photos',
    reviewTitle: 'Add from Photos',
    loading: 'Getting your photos…',
  },

  suggestions: {
    title: 'Suggestions',
    empty: 'Nothing to suggest',
    emptyBody: 'New photos and videos show up here after you open Linger.',
    scanning: 'Looking through your photos…',
    askTitle: 'Find memories in your photos',
    askBody: 'Linger looks for photos and videos you’ve taken and asks which to keep.',
    deniedTitle: 'No access to Photos',
    deniedBody: 'There are no suggestions without it, but you can still add photos yourself.',
    limited: 'Linger only sees the photos you’ve shared with it.',
    shareMore: 'Share more',
    unknownPlace: 'Unknown place',
    unknownDate: 'Unknown date',
    selectAll: 'Select all',
    selectNone: 'Select none',
    notePlaceholder: 'Add a note (optional)',
    save: (n: number) => (n === 0 ? 'Save' : `Save ${n}`),
    skip: 'Skip',
    notNow: 'Not now',
    changeDate: 'Change date',
    skipped: 'Skipped',
    ignoreHere: 'Don’t suggest from here',
    ignoreOffer: (name: string) => `Stop suggesting photos from ${name}?`,
    showAll: (n: number) => `Show all ${n}`,
    item: (kind: 'photo' | 'video', index: number, total: number, missing: boolean) =>
      `${kind === 'photo' ? 'Photo' : 'Video'} ${index} of ${total}${missing ? ', no location' : ''}`,
  },

  where: {
    title: 'Where was this?',
    many: (n: number) => `${plural(n, 'item')} without a location`,
    hint: (name: string, minutes: number, earlier: boolean) =>
      `You were at ${name} ${minutes < 1 ? 'at the same time' : `${duration(minutes)} ${earlier ? 'earlier' : 'later'}`}. Was it here?`,
    hintYes: 'Yes, it was here',
    hereNow: 'I’m here now',
    hereUnavailable: 'Your location isn’t accurate enough right now',
    search: 'Search for a place or address',
    searching: 'Searching…',
    noResults: 'Nothing found. Try something else, or drop a pin.',
    searchFailed: 'Search needs an internet connection. You can still drop a pin.',
    dropPin: 'Drop a pin on the map',
    pinHint: 'Move the map until the pin is in the right spot',
    usePin: 'Use this spot',
    skip: 'Skip this one',
    skipMany: 'Skip these',
    applyAll: (n: number) => `Use for all ${n}`,
  },

  when: {
    title: 'When was this?',
    missing: 'The date is missing or can’t be right.',
    change: 'The other items move by the same amount.',
    year: 'Year',
    month: 'Month',
    day: 'Day',
    hour: 'Hour',
    minute: 'Minute',
    invalid: 'That date doesn’t exist, or is in the future or before 1990.',
  },

  saving: {
    progress: (done: number, total: number) => (total === 1 ? 'Saving' : `Saving ${done} of ${total}`),
    slow: 'The original may still be in iCloud. Downloading it can take a while.',
    carryOn: 'Carry on without it',
    bigTitle: (size: string) => `This needs about ${size}`,
    bigBody: 'Linger keeps its own copy of each photo and video.',
    bigYes: 'Save anyway',
    failedTitle: (n: number) => `${plural(n, 'item')} couldn’t be saved`,
    failedBody: 'Nothing was half-saved. You can try again later.',
    fullTitle: 'Your iPhone is full',
    fullBody: 'Free up some space and try again. Nothing was half-saved.',
    sealed: (place: string) => `Sealed at ${place}`,
    sealedMany: (n: number) => `Sealed in ${n} places`,
    sealedBody: 'It will be here when you come back.',
    sealedOpen: 'It stays open until you leave.',
  },

  capture: {
    cameraTitle: 'Use the camera',
    cameraBody: 'Linger needs the camera to take a photo or video here.',
    allowCamera: 'Allow camera',
    cameraDenied: 'The camera is off for Linger. You can still write a note or add from Photos.',
    microphoneDenied: 'Recording without sound. Turn on the microphone in iPhone Settings.',
    takePhoto: 'Take photo',
    record: 'Start recording',
    stop: 'Stop recording',
    flip: 'Switch camera',
    retake: 'Retake',
    noteTitle: 'Leave a note here',
    notePlaceholder: 'What do you want to find when you come back?',
    noteOptional: 'Add a note (optional)',
    failed: 'That didn’t work. Try again.',
  },

  look: {
    title: 'Look around',
    nextSet: (from: number, to: number, total: number) => `${from}–${to} of ${total}`,
    showNext: 'Show the next ones',
    gallery: 'Show as gallery',
    camera: 'Show in camera',
    askTitle: 'See it where it happened',
    askBody: 'The camera shows what’s in front of you, with your memories over it. Nothing is recorded.',
    allowCamera: 'Allow camera',
    useGallery: 'Use the gallery instead',
    lockedTitle: 'This place has locked',
    lockedBody: 'Come back to open it again.',
    page: (n: number, total: number) => `${n} of ${total}`,
    photo: 'Photo',
    video: 'Video',
    note: 'Note',
  },

  memory: {
    editNote: 'Edit note',
    addNote: 'Add note',
    move: 'Move',
    moveTitle: 'Where does this belong?',
    delete: 'Delete',
    deleteTitle: 'Delete this memory?',
    deleteBody: 'This removes Linger’s copy only. The original in Photos is not affected.',
    deleteNoteBody: 'This can’t be undone.',
    lockedNow: 'You’ve left this place, so it can’t be changed now.',
  },

  correct: {
    title: 'Fix a location',
    body: 'For 24 hours after saving, you can correct where a memory belongs. Its content stays hidden.',
    empty: 'Nothing was saved in the last 24 hours.',
    savedAt: (time: string) => `Saved ${time}`,
  },

  settings: {
    title: 'Settings',
    permissions: 'Permissions',
    photos: 'Photos',
    location: 'Location',
    camera: 'Camera',
    microphone: 'Microphone',
    notifications: 'Notifications',
    status: {
      full: 'On', limited: 'Selected photos', denied: 'Off', undetermined: 'Not asked yet',
      always: 'Always', whenInUse: 'While using', approximate: 'Approximate',
    },
    arrivals: 'Tell me when I’m back',
    arrivalsBody: 'At most two a day, and once a month for each place.',
    memories: 'Memories',
    saveCaptures: 'Save captures to Photos',
    preferGallery: 'Always use the gallery',
    preferGalleryBody: 'Skip the camera view when a place is open.',
    lookBack: 'Suggest photos from',
    correct: 'Fix a recent location',
    ignored: 'Places without suggestions',
    ignoredEmpty: 'None. You can add one after skipping photos from the same place twice.',
    addHere: 'Add where I am now',
    addHereFailed: 'Your location isn’t accurate enough right now.',
    remove: 'Remove',
    storage: 'Storage',
    storageUsed: 'Used by Linger',
    privacy: 'Privacy',
    privacyBody:
      'Your memories stay on this iPhone. Linger has no server, accounts or tracking. Apple Maps receives map positions and search text to draw maps and find names. An iPhone backup may include your memories.\n\nThe lock is part of the experience, not security: your originals are still in Photos.',
    deleteAll: 'Delete everything',
    deleteAllTitle: 'Delete everything?',
    deleteAllBody:
      'All memories, places and settings are removed from Linger for good. Your photos in Photos are not affected.',
    deleteAllConfirm: 'Delete everything',
    developer: 'Developer',
  },

  developer: {
    title: 'Developer',
    fake: 'Fake location',
    latitude: 'Latitude',
    longitude: 'Longitude',
    accuracy: 'Accuracy (m)',
    apply: 'Use this location',
    stop: 'Use real location',
    useCurrent: 'Fill in current',
    distances: 'Live distances',
    goTo: 'Go here',
    goNear: '90 m away',
    goFar: '500 m away',
    lock: 'Lock state',
    seed: 'Add a test note at the faked spot',
    rescan: 'Scan photos again from the start',
    resetOffer: 'Show the arrival offer again',
  },
} as const;

function duration(minutes: number): string {
  if (minutes < 60) return plural(Math.round(minutes), 'minute');
  const hours = Math.round(minutes / 60);
  return plural(hours, 'hour');
}
