import { describe, expect, it, vi } from 'vitest'
import { loadGround, type GroundData } from './groundData.js'

// Canada's ground chunk fails its first load, as a dropped connection would, then loads. The
// module stands for the chunk: reading its ground is the load.
const chunk = vi.hoisted(() => ({ failures: 1, loads: 0 }))

vi.mock('./data/canada.js', () => {
    const ground: GroundData = {
        terrain: {},
        water: 'M0 0Z',
        shoreline: '',
        lining: ['', '', ''],
        hachure: '',
        names: []
    }
    return {
        get GROUND(): GroundData {
            chunk.loads++
            if (chunk.failures > 0) {
                chunk.failures--
                throw new Error('Failed to fetch dynamically imported module')
            }
            return ground
        }
    }
})

describe('loadGround', () => {
    it('keeps no failed load: the next request for that map loads again and gets its ground', async () => {
        await expect(loadGround('map.ca')).rejects.toThrow()
        expect(chunk.loads).toBe(1)

        const ground = await loadGround('map.ca')
        expect(ground.water).toBe('M0 0Z')
        expect(chunk.loads).toBe(2)

        // A loaded ground is kept: a third request loads nothing.
        expect(await loadGround('map.ca')).toBe(ground)
        expect(chunk.loads).toBe(2)
    })
})
