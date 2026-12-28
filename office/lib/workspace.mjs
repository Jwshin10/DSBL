// Gives each coding job its own copy of the repository, so agents never touch the files you have open.

import { execFile } from 'node:child_process'
import { access, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'

const exec = promisify(execFile)

export const slug = (title) =>
  title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '') || 'work'

/** The web address of a GitHub repository, from either form of remote. */
export function githubUrl(remote) {
  const match = remote.trim().match(/github\.com[:/]([^/]+)\/(.+?)(?:\.git)?\/?$/)
  return match ? `https://github.com/${match[1]}/${match[2]}` : null
}

export function createWorkspace({ root, dataDir, base }) {
  const git = async (cwd, ...args) => (await exec('git', args, { cwd, maxBuffer: 32 * 1024 * 1024, windowsHide: true })).stdout.trim()

  return {
    async prepare(job) {
      if (job.place) {
        const there = await access(job.place.cwd).then(() => true, () => false)
        if (there) return job.place
        await git(root, 'worktree', 'prune')
        await git(root, 'worktree', 'add', job.place.cwd, job.place.branch)
        return job.place
      }
      await git(root, 'fetch', '--quiet', 'origin', base).catch(() => {}) // offline: work from what is here
      const start = await git(root, 'rev-parse', '--verify', `origin/${base}`).catch(() => git(root, 'rev-parse', 'HEAD'))
      const branch = `office/${job.id}-${slug(job.title)}-${Date.now().toString(36)}`
      const cwd = path.join(dataDir, 'desks', job.id)
      await mkdir(path.dirname(cwd), { recursive: true })
      await git(root, 'worktree', 'prune')
      await git(root, 'worktree', 'add', '-b', branch, cwd, start)
      return { cwd, branch, start }
    },

    /** Commits whatever is left over and says what changed. Returns null when nothing did. */
    async finish(job) {
      const { cwd, start } = job.place
      if (await git(cwd, 'status', '--porcelain')) {
        await git(cwd, 'add', '-A')
        await git(cwd, 'commit', '-m', job.title, '-m', `Made by ${job.by} in the agent office.`)
      }
      const stat = await git(cwd, 'diff', '--stat', `${start}...HEAD`)
      if (!stat) return null
      const diff = await git(cwd, 'diff', `${start}...HEAD`)
      return { base: start, stat, files: stat.split('\n').length - 1, diff: diff.length > 60_000 ? `${diff.slice(0, 60_000)}\n… the rest is on the branch` : diff }
    },

    /** Pushes the branch and opens a pull request if the GitHub tool is here. Never merges. */
    async ship(job) {
      const { cwd, branch } = job.place
      await git(cwd, 'push', '-u', 'origin', branch)
      const repo = githubUrl(await git(root, 'remote', 'get-url', 'origin'))
      let url = repo && `${repo}/compare/${base}...${branch}?expand=1`
      let opened = false
      try {
        const body = `${job.summary}\n\n${job.check?.remark ? `Checked by ${job.check.by}: ${job.check.remark}\n\n` : ''}Made in the agent office and signed off by the owner.`
        const { stdout } = await exec('gh', ['pr', 'create', '--base', base, '--head', branch, '--title', job.title, '--body', body], { cwd, windowsHide: true })
        const made = stdout.match(/https:\/\/\S+\/pull\/\d+/)
        if (made) [url, opened] = [made[0], true]
      } catch {
        // No GitHub tool, or not signed in to it: the link opens the same page with one more click.
      }
      await git(root, 'worktree', 'remove', '--force', cwd).catch(() => {})
      return { branch, url, opened }
    },

    async discard(job) {
      await git(root, 'worktree', 'remove', '--force', job.place.cwd).catch(() => {})
      await git(root, 'branch', '-D', job.place.branch).catch(() => {})
      job.place = null
    },
  }
}
