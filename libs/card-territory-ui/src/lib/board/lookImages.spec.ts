import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Facing } from '@tabletop/card-territory'
import { Color } from '@tabletop/common'
import { PYRAMID_LOOKS } from './looks.js'
import { BLACK_LOOKS } from './blackLooks.generated.js'
import { LYING_LOOKS } from './lyingLooks.generated.js'

// Each image the page asks for, with the priority it was asked at.
class AskedImage {
    static asked: AskedImage[] = []
    fetchPriority = 'auto'
    src = ''
    private readonly loads: (() => void)[] = []
    constructor() {
        AskedImage.asked.push(this)
    }
    addEventListener(type: string, listener: () => void) {
        if (type === 'load') this.loads.push(listener)
    }
    load() {
        for (const listener of this.loads) listener()
    }
}

const asked = () => AskedImage.asked.map(({ src, fetchPriority }) => `${src} ${fetchPriority}`)

// The module holds what it has asked for, so each test takes a fresh one.
const fresh = () => import('./lookImages.js')

describe('fetching the looks', () => {
    beforeEach(() => {
        AskedImage.asked = []
        vi.resetModules()
        vi.stubGlobal('Image', AskedImage)
    })
    afterEach(() => vi.unstubAllGlobals())

    it('asks again at high priority for a look still on its way at low', async () => {
        const { fetchLook } = await fresh()
        fetchLook('a.webp', 'low')
        fetchLook('a.webp', 'high')
        fetchLook('a.webp', 'high')
        expect(asked()).toEqual(['a.webp low', 'a.webp high'])
    })

    it('asks only once for a look asked for at high, or already arrived', async () => {
        const { fetchLook, lookArrived } = await fresh()
        fetchLook('a.webp', 'high')
        fetchLook('a.webp', 'low')
        fetchLook('b.webp', 'low')
        AskedImage.asked[1]!.load()
        expect(lookArrived('b.webp')).toBe(true)
        fetchLook('b.webp', 'high')
        expect(asked()).toEqual(['a.webp high', 'b.webp low'])
    })

    it('has the looks of the pyramids standing, and of black and lying ones once a title adds them', async () => {
        const { addLooks, lookUrl } = await fresh()
        const shipped = () => PYRAMID_LOOKS.filter((look) => lookUrl(look) !== undefined)
        const standing = PYRAMID_LOOKS.filter(({ facing }) => facing === Facing.Up)
        expect(shipped()).toEqual(standing.filter(({ color }) => color !== Color.Black))
        addLooks(BLACK_LOOKS)
        expect(shipped()).toEqual(standing)
        addLooks(LYING_LOOKS)
        expect(shipped()).toEqual(PYRAMID_LOOKS)
    })

    it('asks ahead of need only for the looks the title ships', async () => {
        const { addLooks, fetchAllLooks } = await fresh()
        const [look] = PYRAMID_LOOKS
        const red = new Set([Color.Red] as const)
        fetchAllLooks(look!.view, red)
        // Three sizes in two views.
        expect(AskedImage.asked).toHaveLength(6)
        addLooks(LYING_LOOKS)
        fetchAllLooks(look!.view, red)
        expect(AskedImage.asked).toHaveLength(30)
    })
})
