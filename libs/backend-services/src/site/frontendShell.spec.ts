import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { FrontendShell } from './frontendShell.js'

describe('FrontendShell', () => {
    let root: string
    let shell: FrontendShell

    async function publish(version: string, html: string) {
        await mkdir(path.join(root, version), { recursive: true })
        await writeFile(path.join(root, version, 'index.html'), html)
    }

    beforeEach(async () => {
        root = await mkdtemp(path.join(tmpdir(), 'frontend-shell-'))
        shell = new FrontendShell((version) => path.join(root, version, 'index.html'))
    })

    afterEach(async () => {
        await rm(root, { recursive: true, force: true })
    })

    it('reads the page of the version asked for', async () => {
        await publish('1.0.0', 'one')
        await publish('2.0.0', 'two')

        expect(await shell.html('1.0.0')).toBe('one')
        expect(await shell.html('2.0.0')).toBe('two')
    })

    it('keeps a version in memory, since a published build never changes', async () => {
        await publish('1.0.0', 'one')
        await shell.html('1.0.0')
        await rm(path.join(root, '1.0.0'), { recursive: true })

        expect(await shell.html('1.0.0')).toBe('one')
    })

    it('names the version, not the file, when a version cannot be read', async () => {
        await expect(shell.html('1.0.0')).rejects.toThrow(
            new Error('Frontend 1.0.0 has no site page to serve')
        )
    })

    it('tries again after a version could not be read', async () => {
        await expect(shell.html('1.0.0')).rejects.toThrow()
        await publish('1.0.0', 'one')

        expect(await shell.html('1.0.0')).toBe('one')
    })
})
