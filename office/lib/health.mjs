// The opening check: everything a job needs, tried before the first job starts.

import { execFile } from 'node:child_process'
import { statfs } from 'node:fs/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)
const GB = 1024 ** 3

/** Each line says whether it is fine, whether work must wait for it, and what to do about it. */
export async function checkOffice({ home, base, workspace, account }) {
  const attempt = async (name, needed, fix, test) => {
    try {
      const note = await test()
      return { name, needed, ok: true, note: note || 'Ready' }
    } catch (error) {
      return { name, needed, ok: false, note: fix, detail: String(error?.stderr || error?.message || error).trim().slice(-400) }
    }
  }
  const store = `${home}/repo.git`
  const git = await attempt('Git', true, 'Install Git from https://git-scm.com and open the office again.', () => run('git', ['--version'], { windowsHide: true }).then((r) => r.stdout.trim()))
  if (!git.ok) return [git]
  const copy = await attempt("The office's own copy of the project", true, 'The office could not copy the project. The detail below says why.', () => workspace.open())
  const rest = await Promise.all([
    attempt('Sending work to GitHub', true, 'Git could not reach GitHub with your sign-in. In a terminal in your project folder, run "git push" once and sign in when it asks.', () => {
      if (!copy.ok) throw new Error('There is no copy of the project yet.')
      return run('git', ['push', '--dry-run', 'origin', `refs/remotes/origin/${base}:refs/heads/office/opening-check`], { cwd: store, windowsHide: true, timeout: 120_000 }).then(() => '')
    }),
    attempt('Opening pull requests', false, 'Without the GitHub tool you get a link that needs one more click. To have pull requests open by themselves, install it from https://cli.github.com and run "gh auth login".', () => run('gh', ['auth', 'status'], { windowsHide: true, timeout: 30_000 }).then(() => '')),
    attempt('Claude', true, 'Claude is not signed in on this computer. Open a terminal, run "claude", sign in, then check again.', account),
    attempt('Disk space', true, 'The desks need about 5 GB. Free some space, then check again.', async () => {
      const disk = await statfs(home)
      const free = (disk.bavail * disk.bsize) / GB
      if (free < 5) throw new Error(`${free.toFixed(1)} GB free`)
      return `${Math.floor(free)} GB free`
    }),
  ])
  return [git, copy, ...rest]
}
