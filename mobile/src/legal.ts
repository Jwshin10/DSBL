/**
 * The privacy policy and the terms, shown inside the app. The privacy policy has to match what the
 * app and the server really do: change it together with them. Then change its date and run
 * `npm run legal`, which writes the public copies in `docs/`.
 */

/** Who runs Linger. In `app.config.ts`, which stops App Store builds until it is filled in. */
export type Operator = { name: string; country: string; email: string };

export type LegalSection = { heading?: string; body?: string; points?: readonly string[] };
export type LegalText = { title: string; updated: string; sections: readonly LegalSection[] };

/** Nobody younger can make an account. In Korea, younger children need a parent's consent. */
export const MIN_AGE = 14;

const runBy = (by: Operator | null) =>
  by
    ? `Linger is run by ${by.name}, ${by.country}. You can reach us at ${by.email}.`
    : 'This is a test version of Linger. Who runs it and how to reach them will be here before it is released.';

export const privacyPolicy = (by: Operator | null): LegalText => ({
  title: 'Privacy policy',
  updated: '31 December 2026',
  sections: [
    {
      body: 'Linger keeps your memories on your iPhone. They go to our server only if you share them with friends or turn on backup. There are no ads, no tracking and no analytics.',
    },
    { body: runBy(by) },
    {
      heading: 'What stays on your iPhone',
      points: [
        'The photos, videos, notes and drawings you save, and where they happened. If you share them or back them up, a copy also goes to our server.',
        'Your location while you use the app. It is checked on the phone to see whether a memory opens.',
        'Your photo library. Linger looks through it on the phone to suggest memories, and never changes or deletes the photos in it.',
      ],
    },
    {
      heading: 'What goes to our server, and when',
      points: [
        'When you make an account: your email address, your username, and your avatar and bio if you set them.',
        'When you add friends: who you are friends with, your requests, and who you have blocked.',
        'When you share a memory: the memory, its date, its place and the friends you chose.',
        'When you turn on backup: all your memories with their dates and places, except videos over 50 MB.',
        'While Nearby is open: your location, rounded to an area of about 80 metres. It is used only to find people close by and is never shown to anyone. We also count how many spots you looked from that day, without saying where.',
        'When you arrive at a friend’s memory: your location, to check that you are there. It isn’t kept.',
        'When you report a memory: your account, the memory’s owner, and a copy of its note and drawing, with its photo or video.',
      ],
    },
    {
      body: 'We use this only to make these features work and to deal with reports. We don’t sell it or use it for advertising. An account is optional: without one, none of it is sent.',
    },
    {
      heading: 'Who can see it',
      points: [
        'Friends you choose can open what you share with them, at the place where it happened. Friends also see your username, avatar and bio.',
        'People you send a request to or meet through Nearby see your username and avatar.',
        'We can technically see what is on the server, including shared and backed-up memories.',
        'Supabase stores the server’s data for us, and an email service delivers your sign-in codes. They may use it only to do that.',
        'Apple receives map positions and search text, to draw maps and find place names.',
      ],
    },
    {
      heading: 'How long we keep it',
      points: [
        'Shared and backed-up memories stay until you delete them, stop sharing them or turn off backup.',
        'Your account stays until you delete it.',
        'Nearby stops using your location within about 30 seconds of leaving the screen.',
        'Reports, and a reported photo or video, are kept until they have been dealt with, even if the memory or the account is deleted.',
      ],
    },
    {
      heading: 'Your choices',
      points: [
        'Delete your account in Friends, under Account. Your profile, friends, backup and everything you shared are removed from the server. Memories on your iPhone stay.',
        'Delete everything in Settings also removes the memories on your iPhone.',
        'Stop sharing or backing up at any time in the app.',
        'Turn off a permission in iPhone Settings. Features that need it stop working.',
        'Ask us for a copy of your data, a correction or its deletion.',
      ],
    },
    {
      heading: 'Age',
      body: `Linger accounts are for people aged ${MIN_AGE} or older. If you believe a younger child has made one, tell us and we will delete it.`,
    },
    {
      heading: 'Changes',
      body: 'If this policy changes in a way that matters, we will say so in the app before it takes effect.',
    },
  ],
});

export const terms = (by: Operator | null): LegalText => ({
  title: 'Terms of use',
  updated: '31 December 2026',
  sections: [
    { body: 'These are the rules for using Linger. By making an account you agree to them.' },
    { body: runBy(by) },
    {
      heading: 'Your account',
      points: [
        `You must be ${MIN_AGE} or older to have one.`,
        'Use an email address that is yours, and keep your sign-in codes to yourself.',
        'You can delete your account at any time in Friends, under Account.',
      ],
    },
    {
      heading: 'What you save and share',
      points: [
        'It stays yours. You let us store it, and show it to the friends you choose, only so that Linger works.',
        'Share only what you have the right to share. Ask people before you share a picture of them.',
      ],
    },
    {
      heading: 'What isn’t allowed',
      body: 'We don’t tolerate offensive content or people who abuse others. Don’t use Linger to:',
      points: [
        'threaten, bully, harass or stalk anyone, or lead them somewhere unsafe',
        'share sexual content, hatred, or anything that harms children',
        'share intimate or private pictures of someone without their consent',
        'break the law, or pretend to be someone else',
        'get around the limits of the app or the server, or disturb them for others',
      ],
    },
    {
      heading: 'Reporting and blocking',
      body: 'You can report any memory a friend shared with you, and block anyone. We look at reports, and may remove content or close the account of anyone who breaks these rules.',
    },
    {
      heading: 'Be careful out there',
      body: 'Look where you are going, and don’t go anywhere closed, private or dangerous to open a memory. GPS and the compass can be wrong.',
    },
    {
      heading: 'What we can’t promise',
      points: [
        'Linger is free and comes as it is. It can have faults, and Friends and backup can be unavailable at times.',
        'Backup is a help, not a guarantee. Keep your originals in Photos.',
        'The lock is part of the experience, not security.',
        'As far as the law allows, we aren’t responsible for losses that come from using Linger. Nothing here takes away rights the law gives you.',
      ],
    },
    {
      heading: 'Changes and the law',
      body: `If these terms change in a way that matters, we will say so in the app before they take effect. ${by ? `The law of ${by.country} applies, along with the consumer rights you have where you live. ` : ''}Apple’s standard licence agreement for apps also applies when you get Linger from the App Store.`,
    },
  ],
});

/** The same text as a web page. */
export const asMarkdown = ({ title, updated, sections }: LegalText) =>
  [
    `# Linger: ${title.toLowerCase()}`,
    `Last changed on ${updated}`,
    ...sections.flatMap(({ heading, body, points }) => [
      heading && `## ${heading}`,
      body,
      points?.map((point) => `- ${point}`).join('\n'),
    ]),
  ].filter(Boolean).join('\n\n') + '\n';
