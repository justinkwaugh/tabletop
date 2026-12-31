import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Each image the page asks for, arriving when the test says.
class AskedImage {
    static asked: AskedImage[] = []
    fetchPriority = 'auto'
    src = ''
    private readonly loads: (() => void)[] = []
    private readonly errors: (() => void)[] = []
    constructor() {
        AskedImage.asked.push(this)
    }
    addEventListener(type: string, listener: () => void) {
        if (type === 'load') this.loads.push(listener)
        else this.errors.push(listener)
    }
    decode(): Promise<void> {
        return new Promise((resolve, reject) => {
            this.loads.push(resolve)
            this.errors.push(() => reject(new Error('no image')))
        })
    }
    load() {
        for (const listener of this.loads) listener()
    }
    fail() {
        for (const listener of this.errors) listener()
    }
}

const asked = () => AskedImage.asked.map(({ src, fetchPriority }) => `${src} ${fetchPriority}`)

// The module holds what it has asked for, so each test takes a fresh one.
async function fresh() {
    const { setCardRules } = await import('./cardRules.js')
    setCardRules({ artUrl: (cardId) => (cardId < 10 ? `${cardId}` : undefined) })
    return import('./artImages.js')
}

describe('fetching the cards’ art', () => {
    beforeEach(() => {
        AskedImage.asked = []
        vi.resetModules()
        vi.stubGlobal('Image', AskedImage)
    })
    afterEach(() => vi.unstubAllGlobals())

    it('fetches the deck a few cards at a time', async () => {
        const { fetchDeckArt } = await fresh()
        fetchDeckArt([0, 1, 2, 3, 4])
        expect(asked()).toEqual(['0 low', '1 low', '2 low'])
        AskedImage.asked[1]!.load()
        expect(asked()).toEqual(['0 low', '1 low', '2 low', '3 low'])
        AskedImage.asked[0]!.fail()
        expect(asked().at(-1)).toBe('4 low')
    })

    it('asks for no more of the deck once stopped, until asked again', async () => {
        const { fetchDeckArt } = await fresh()
        const stop = fetchDeckArt([0, 1, 2, 3, 4])
        stop()
        AskedImage.asked[0]!.load()
        AskedImage.asked[1]!.fail()
        expect(asked()).toEqual(['0 low', '1 low', '2 low'])
        fetchDeckArt([0, 1, 2, 3, 4])
        expect(asked().slice(3)).toEqual(['1 low', '3 low'])
    })

    it('fetches a card needed now at once, and not again in its turn', async () => {
        const { fetchDeckArt, readyArt } = await fresh()
        fetchDeckArt([0, 1, 2, 3, 4])
        void readyArt([3])
        expect(asked().at(-1)).toBe('3 high')
        AskedImage.asked[0]!.load()
        expect(asked()).toEqual(['0 low', '1 low', '2 low', '3 high', '4 low'])
    })

    it('has nothing to wait for once the art is ready, or for a card without any', async () => {
        const { readyArt } = await fresh()
        const ready = readyArt([0])
        AskedImage.asked[0]!.load()
        await ready
        expect(readyArt([0, 12])).toBeUndefined()
    })

    it('stops waiting for art that cannot be fetched, and asks again next time', async () => {
        const { readyArt } = await fresh()
        const ready = readyArt([0])
        AskedImage.asked[0]!.fail()
        await ready
        void readyArt([0])
        expect(asked()).toEqual(['0 high', '0 high'])
    })
})
