import { describe, expect, it } from 'vitest'
import { CraftsmanType, type CraftsmanSite } from '@tabletop/great-zimbabwe'
import { canTurnInPlace, pressedSite, sitesAbout } from './tileTurns.js'

const south: CraftsmanSite = { cell: '5,5', turned: false }
const west: CraftsmanSite = { cell: '4,5', turned: true }
const north: CraftsmanSite = { cell: '5,4', turned: false }
const east: CraftsmanSite = { cell: '5,5', turned: true }
const around = [east, north, west, south]

describe('turning a tile in hand', () => {
    it('steps clockwise about the pressed square, from the way the tile lies unturned', () => {
        expect(sitesAbout(CraftsmanType.Potter, around, '5,5')).toEqual([south, west, north, east])
        let held = pressedSite(CraftsmanType.Potter, around, '5,5')
        const seen = [held]
        for (let press = 0; press < 4; press++) {
            held = pressedSite(CraftsmanType.Potter, around, '5,5', held)
            seen.push(held)
        }
        expect(seen).toEqual([south, west, north, east, south])
    })

    it('skips the ways the tile does not fit', () => {
        const fits = [east, south]
        expect(pressedSite(CraftsmanType.Potter, fits, '5,5', south)).toEqual(east)
        expect(pressedSite(CraftsmanType.Potter, fits, '5,5', east)).toEqual(south)
        expect(canTurnInPlace(CraftsmanType.Potter, fits, south)).toBe(true)
        expect(canTurnInPlace(CraftsmanType.Potter, [south], south)).toBe(false)
    })

    it('turns about whichever square of the tile is pressed', () => {
        const fits = [south, { cell: '4,6', turned: true }]
        expect(pressedSite(CraftsmanType.Potter, fits, '5,6', south)).toEqual({
            cell: '4,6',
            turned: true
        })
    })

    it('leaves a square tile as it lies, and puts a new one with its corner on the press', () => {
        const corner: CraftsmanSite = { cell: '5,5', turned: false }
        const beside: CraftsmanSite = { cell: '4,5', turned: false }
        const sites = [beside, corner]
        expect(pressedSite(CraftsmanType.IvoryCarver, sites, '5,5')).toEqual(corner)
        expect(pressedSite(CraftsmanType.IvoryCarver, sites, '5,5', beside)).toEqual(beside)
        expect(pressedSite(CraftsmanType.IvoryCarver, sites, '5,5', corner)).toEqual(corner)
        expect(canTurnInPlace(CraftsmanType.IvoryCarver, sites, corner)).toBe(false)
    })
})
