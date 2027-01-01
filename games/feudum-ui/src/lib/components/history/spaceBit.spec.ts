// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it, vi } from 'vitest'
import { Spaces } from '@tabletop/feudum'
import { everyAssetSupplied } from '$lib/testing/fakeArt.js'
import { MapArea, spaceGeometry } from '$lib/utils/boardGeometry.js'
import SpaceBit from './SpaceBit.svelte'

// The boards are the printed ones here, whether or not their pictures are in the folder.
const folder = vi.hoisted(() => {
    const files: Record<string, string> = {}
    return { files }
})
vi.mock('$lib/art/suppliedFiles.js', () => ({
    get suppliedFiles() {
        return folder.files
    }
}))
folder.files = everyAssetSupplied()

const Size = 26

function middleOf(body: string) {
    const [, width] = body.match(/background-size: ([-\d.]+)px/) ?? []
    const [, left, top] = body.match(/background-position: ([-\d.]+)px\s+([-\d.]+)px/) ?? []
    const scale = Number(width) / MapArea.width
    return {
        x: MapArea.x + (Size / 2 - Number(left)) / scale,
        y: MapArea.y + (Size / 2 - Number(top)) / scale
    }
}

describe('a space told by its round bit of the map', () => {
    it.each(Spaces.map(({ id }) => id))('%s is cut from its own place', (spaceId) => {
        const { body } = render(SpaceBit, { props: { spaceId, size: Size } })
        const middle = middleOf(body)
        const { centre } = spaceGeometry(spaceId)
        expect(middle.x).toBeCloseTo(centre.x, 3)
        expect(middle.y).toBeCloseTo(centre.y, 3)
        expect(body).toMatch(/background-image: url/)
        expect(body.replace(/<[^>]*>/g, '')).not.toMatch(/\d/)
    })
})
