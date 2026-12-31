import type { ExpoConfig } from 'expo/config';

/**
 * Free Apple IDs can't share a bundle ID, so each person can set their own for local builds:
 * DSBL_BUNDLE_ID in the environment. Released builds use the default.
 */
const bundleIdentifier = process.env.DSBL_BUNDLE_ID ?? 'com.dsbl.app.dev';

/** The project on expo.dev. Not a secret: every published version names it. */
const projectId = process.env.EXPO_PROJECT_ID ?? '52478788-ab17-4033-aae8-3932a4d82efa';

/**
 * Who runs Linger, shown in the privacy policy, the terms and Settings: a legal name, a country and
 * an email address anyone may see. After a change, run `npm run legal`.
 */
const operator: { name: string; country: string; email: string } | null = {
  name: 'Junwoo Shin',
  country: 'South Korea',
  email: 'LingerSupportSystem@gmail.com',
};

/**
 * Stops a build for the App Store that would quietly lack friends and backup, or let people fake
 * their location. The values come from the "production" environment on expo.dev: see the README.
 */
if (process.env.EAS_BUILD_PROFILE === 'production') {
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL || !process.env.EXPO_PUBLIC_SUPABASE_KEY) {
    throw new Error('EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY are missing. See "Full builds" in mobile/README.md.');
  }
  if (!operator) {
    throw new Error('Fill in `operator` in mobile/app.config.ts: Apple wants to see who runs the app and how to reach them.');
  }
  if (process.env.EXPO_PUBLIC_DEVELOPER) {
    throw new Error('EXPO_PUBLIC_DEVELOPER must not be set for the App Store: it lets people fake their location.');
  }
}

/**
 * Only the version published for Expo Go updates over the internet (see
 * .github/workflows/publish.yml). Full builds never contact Expo: see SPEC.md section 12.
 */
const forExpoGo = process.env.DSBL_PUBLISH === '1';

const uses = {
  photos: 'Linger looks for photos and videos you’ve taken and asks which ones to keep as memories.',
  savePhotos: 'Linger saves photos and videos you take in the app to your library, so you don’t lose them.',
  locationInUse: 'Linger uses your location to open memories when you’re back where they happened, to place new ones, and to find friends nearby when you ask.',
  locationAlways: 'Linger can tell you when you return to a place with a memory, even when the app is closed. That check happens on your iPhone.',
  camera: 'Linger shows your memories over what’s in front of you, and lets you take new ones.',
  microphone: 'Linger records sound with the videos you take.',
  motion: 'Linger uses the way you hold your iPhone to show each memory in the direction it was taken.',
};

const config: ExpoConfig = {
  name: 'Linger',
  // The project's address on expo.dev. Renaming it would break publishing.
  slug: 'dsbl',
  scheme: 'linger',
  version: '0.1.0',
  platforms: ['ios'],
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    icon: {
      light: './assets/images/icon.png',
      dark: './assets/images/icon-dark.png',
      tinted: './assets/images/icon-tinted.png',
    },
    bundleIdentifier,
    supportsTablet: false,
    config: { usesNonExemptEncryption: false },
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      // Only from people who add friends: their account, and what they choose to share.
      NSPrivacyCollectedDataTypes: ['EmailAddress', 'UserID', 'PhotosorVideos', 'PreciseLocation', 'OtherUserContent'].map((type) => ({
        NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${type}`,
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
      })),
      // Reasons declared by the app's packages. iOS wants them in the app's own manifest too.
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1', '0A2A.1', '3B52.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
          NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
        },
      ],
    },
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-background-task',
    ['expo-splash-screen', { image: './assets/images/splash.png', imageWidth: 120, backgroundColor: '#F6EAD7', dark: { image: './assets/images/splash-dark.png', backgroundColor: '#241A17' } }],
    ['expo-media-library', { photosPermission: uses.photos, savePhotosPermission: uses.savePhotos, preventAutomaticLimitedAccessAlert: true }],
    ['expo-image-picker', { photosPermission: uses.photos, cameraPermission: uses.camera, microphonePermission: uses.microphone }],
    ['expo-location', {
      locationWhenInUsePermission: uses.locationInUse,
      locationAlwaysAndWhenInUsePermission: uses.locationAlways,
      locationAlwaysPermission: uses.locationAlways,
      motionUsagePermission: uses.motion,
      // Precise Location is changed in Settings, so the temporary prompt isn't used.
      locationFullAccuracyPermission: false,
    }],
    ['expo-camera', { cameraPermission: uses.camera, microphonePermission: uses.microphone, barcodeScannerEnabled: false }],
    ['expo-sensors', { motionPermission: uses.motion }],
    ['expo-video', { supportsBackgroundPlayback: false, supportsPictureInPicture: false }],
    // Local notifications only: free Apple accounts can't sign apps that use remote push.
    ['expo-notifications', { enableRemoteNotifications: false }],
  ],
  // Expo Go accepts only updates made for its own SDK version.
  runtimeVersion: { policy: 'sdkVersion' },
  updates: forExpoGo ? { url: `https://u.expo.dev/${projectId}` } : { enabled: false },
  extra: { eas: { projectId }, operator },
  experiments: { typedRoutes: true },
};

export default config;
