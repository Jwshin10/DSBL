// Who works here. Change names and jobs freely; keep the ids, because saved work points at them.

export const DEPARTMENTS = {
  coding: { name: 'Coding', does: 'builds, improves and fixes the app' },
  research: { name: 'Research', does: 'reads the web and the code, and reports back' },
  marketing: { name: 'Marketing', does: 'names, words, store pages and launch plans' },
}

export const STAFF = [
  { id: 'mina', name: 'Mina', role: 'Manager', dept: 'front', trait: 'warm, quick, organised' },
  { id: 'theo', name: 'Theo', role: 'Ideas and planning', dept: 'ideas', trait: 'curious, inventive, a little theatrical' },
  { id: 'vera', name: 'Vera', role: 'Reviewer', dept: 'board', trait: 'exacting; asks what could break' },
  { id: 'otis', name: 'Otis', role: 'Reviewer', dept: 'board', trait: 'calm; looks for the simpler way' },
  { id: 'june', name: 'June', role: 'Reviewer', dept: 'board', trait: 'speaks for the people who use the app' },
  // Each builder has a desk of their own: the place in this list is the desk's number.
  { id: 'ravi', name: 'Ravi', role: 'Builder', dept: 'coding', trait: 'calm, tidy, tests everything' },
  { id: 'elle', name: 'Elle', role: 'Builder', dept: 'coding', trait: 'fast, visual, cares about feel' },
  { id: 'bruno', name: 'Bruno', role: 'Builder', dept: 'coding', trait: 'patient, finds the real cause' },
  { id: 'noor', name: 'Noor', role: 'Researcher', dept: 'research', trait: 'checks sources, says when unsure' },
  { id: 'felix', name: 'Felix', role: 'Researcher', dept: 'research', trait: 'compares options, likes tables' },
  { id: 'coco', name: 'Coco', role: 'Marketer', dept: 'marketing', trait: 'plain words, no hype' },
  { id: 'dev', name: 'Dev', role: 'Marketer', dept: 'marketing', trait: 'thinks about who would love this and where they are' },
  { id: 'gus', name: 'Gus', role: 'Shipping', dept: 'dock', trait: 'careful with boxes' },
]

export const TEMP_NAMES = [
  'Pip', 'Ada', 'Milo', 'Suki', 'Hugo', 'Ines', 'Omar', 'Wren', 'Kit', 'Lena', 'Taro', 'Bea',
  'Nico', 'Yuna', 'Sol', 'Fern', 'Ivo', 'Maya', 'Rex', 'Opal', 'Jae', 'Cleo', 'Finn', 'Zuri',
]
