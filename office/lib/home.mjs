// Where everything is kept. Setup and the desktop icon use this too, before any package is installed.

import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { slug } from './workspace.mjs'

export const readConfig = async () => JSON.parse(await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'office.config.json'), 'utf8'))

/** In the user's home folder, away from OneDrive, which would try to sync every package. */
export const officeHome = async (config) => path.resolve(process.env.OFFICE_HOME ?? path.join(homedir(), '.agent-office', slug((config ?? await readConfig()).project)))
