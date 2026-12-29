// The office's own tools, as every agent sees them. Claude stores an agent's opening instructions, tools first,
// and reads them back for a tenth of the price when the next agent's are the same word for word. So everyone
// who works in the code is shown the same list, and agents.mjs refuses what isn't part of someone's work.

import { DEPARTMENTS } from './staff.mjs'

export const LANES = ['fix', 'feature', 'big']
/** How agents name whoever they bring in. */
export const NAMING = 'make up a first name nobody here has. Take it from anywhere in the world, and not one of the usual ones.'
export const builds = (dept) => Boolean(DEPARTMENTS[dept]?.builds)

/** `team` is everyone who builds. The list only changes when someone is hired or let go. */
export function toolShapes({ areas, team }) {
  const names = team.map((s) => s.name)
  return {
    tell_owner: {
      about: 'Answer the owner when they have spoken to you. Not for progress: your final note covers that.',
      fields: { message: { type: 'text', max: 1500 } },
    },
    add_lesson: {
      about: 'Write one line in the office notebook that will save the next person time.',
      fields: { area: { type: 'choice', values: areas }, lesson: { type: 'text', max: 200 } },
    },
    message_colleague: {
      about: `Tell or ask a colleague something. They see it while they work, so carry on without waiting; an answer reaches you the same way. If they are not working, you get their last note instead. ${names.join(', ')}.`,
      fields: { who: { type: 'choice', values: names }, message: { type: 'text', max: 600 } },
    },
    pitch_idea: {
      about: 'For planning rounds: put one idea forward.',
      fields: {
        title: { type: 'text', max: 90, about: 'What to do, starting with a verb' },
        why: { type: 'text', max: 240, about: 'What changes for the person using the app, in one or two short sentences. The owner decides from this' },
        plan: { type: 'text', max: 1800, about: 'How it works and how to build it, with the files to start from' },
        improves: { type: 'text', max: 60, optional: true, about: 'Needed when the office is improving what already exists: the existing feature this makes better or safer' },
        area: { type: 'choice', values: areas },
        size: { type: 'choice', values: LANES },
        urgent: { type: 'choice', values: ['no', 'yes'], about: 'Yes only for a bug that stops the app from working' },
        specialist: { type: 'text', max: 200, optional: true, about: `Leave out unless this needs a skill the builders lack. Then write: Name | role: what they should be good at. For the name, ${NAMING}` },
      },
    },
    sign_off: {
      about: 'For reviews: give your decision on this work.',
      fields: { decision: { type: 'choice', values: ['pass', 'send_back'] }, remark: { type: 'text', max: 1200 } },
    },
    take_on_work: {
      about: 'For talks with the owner: take on a piece of work they asked you for. You start as soon as this talk is over.',
      fields: {
        title: { type: 'text', max: 120 },
        brief: { type: 'text', max: 6000 },
        area: { type: 'choice', values: areas },
        size: { type: 'choice', values: LANES, about: 'fix: a contained correction. feature: one builder in one go. big: several parts, or server, database or new packages' },
      },
    },
  }
}
