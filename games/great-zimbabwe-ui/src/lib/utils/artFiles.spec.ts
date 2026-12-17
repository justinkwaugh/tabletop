import { describe, expect, it } from 'vitest'
import { readdirSync } from 'node:fs'
import { artFiles } from './artFiles.js'

const FOLDER = new URL('../images/', import.meta.url)

describe('the component art', () => {
    it('lists every image in the folders, and nothing else', () => {
        const onDisk = readdirSync(FOLDER, { recursive: true, encoding: 'utf8' })
            .filter((path) => path.endsWith('.webp') && path.includes('/'))
            .map((path) => path.replace(/\.webp$/, ''))
        expect(Object.keys(artFiles).toSorted()).toEqual(onDisk.toSorted())
    })
})
