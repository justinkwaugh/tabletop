import type { BoundingBox, RectangleDimensions } from '@tabletop/common'
import { GuildTrackSpaces } from '@tabletop/feudum'
import { describe, expect, it, vi } from 'vitest'
import { everyAssetSupplied } from '$lib/testing/fakeArt.js'
import { GuildBox, uprightTurn } from '$lib/utils/boardGeometry.js'
import { rankMarkerBox, rankReeveBox } from '$lib/utils/rankMarkers.js'
import {
    guildTarget,
    reeveNote,
    reeveTarget,
    strongestChip,
    type BoardOffer,
    type BoardTarget,
    type BoardTargetOffer
} from './boardOffer.js'
import { chipBox, crossBox, declineAt } from './chipPairs.js'
import { sizeOf } from './chipSize.js'
import { askedGrown, askedNowhere, GrownScale, reeveGrownOf } from './reeveGrown.js'
import { uprightBox } from './tradeTabs.js'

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

/** R-4.7 Each guild's journeyman's and master's. */
const Places = GuildTrackSpaces.filter(({ rank }) => rank !== 'apprentice')

/** In px. */
const Boards = [
    { phone: '375x812', width: 359 },
    { phone: '390x844', width: 374 },
    { phone: '812x375', width: 195 },
    { phone: '667x375', width: 170 }
] as const

const meets = (a: BoundingBox, b: BoundingBox) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

const inside = (box: BoundingBox, on: RectangleDimensions) =>
    box.x >= 0 && box.y >= 0 && box.x + box.width <= on.width && box.y + box.height <= on.height

function drawn(space: (typeof Places)[number], width: number, points: number) {
    const board = { width, height: (width * GuildBox.width) / GuildBox.height }
    const chip = strongestChip([reeveNote(space.guild, points)])
    if (!chip) {
        throw new Error('The reeve’s note is a chip')
    }
    const { at, height, chipAt, crossRight, sized } = reeveGrownOf(space.id, board, chip)
    const px = ({ x, y, width: across, height: down }: BoundingBox): BoundingBox => ({
        x: x * GrownScale,
        y: y * GrownScale,
        width: across * GrownScale,
        height: down * GrownScale
    })
    const chipMiddle = { x: at.x + chipAt.x, y: at.y + chipAt.y }
    const crossMiddle = { x: chipMiddle.x + declineAt(sized), y: chipMiddle.y }
    const turn = uprightTurn(space.guild)
    const unit = board.height / GuildBox.width
    const upright = (box: BoundingBox): BoundingBox => {
        const { x, y, width: across, height: down } = uprightBox(box, turn)
        return { x: x * unit, y: y * unit, width: across * unit, height: down * unit }
    }
    return {
        board,
        ring: px({ x: at.x - height / 2, y: at.y - height / 2, width: height, height }),
        chip: px(chipBox(sized, chipMiddle)),
        cross: px(crossBox(sizeOf(sized), crossMiddle)),
        crossRight: (crossMiddle.x + crossRight) * GrownScale,
        reeve: upright(rankReeveBox(space.id, -turn)),
        markers: GuildTrackSpaces.filter(({ guild }) => guild === space.guild).map(({ id }) =>
            upright(rankMarkerBox(id))
        )
    }
}

const middleOf = ({ x, y, width, height }: BoundingBox) => ({ x: x + width / 2, y: y + height / 2 })

describe('Contract, Follow-ups: the reeve’s place, chip and red cross on a phone’s grown board', () => {
    for (const { phone, width } of Boards) {
        it.each(Places.map((space) => [space.id, space] as const))(
            `R-4.7 ${phone}, %s: the ring is round where the reeve will stand`,
            (_id, space) => {
                const { ring, reeve, board } = drawn(space, width, 1)
                expect(middleOf(ring).x).toBeCloseTo(middleOf(reeve).x, 6)
                expect(middleOf(ring).y).toBeCloseTo(middleOf(reeve).y, 6)
                if (phone === '667x375') {
                    expect(ring.width).toBeCloseTo(reeve.width, 6)
                } else {
                    expect(ring.width).toBeGreaterThanOrEqual(27)
                }
                expect(inside(ring, board)).toBe(true)
            }
        )

        it.each(Places.map((space) => [space.id, space] as const))(
            `R-4.7 ${phone}, %s: the chip and its cross stand whole on the board, under the place, over no marker`,
            (_id, space) => {
                for (const points of [1, 2]) {
                    const { board, ring, chip, cross, markers, crossRight } = drawn(
                        space,
                        width,
                        points
                    )
                    expect(chip.height).toBeCloseTo(44, 6)
                    expect(inside(chip, board), JSON.stringify({ chip, board })).toBe(true)
                    expect(inside(cross, board), JSON.stringify({ cross, board })).toBe(true)
                    expect(crossRight).toBeLessThanOrEqual(board.width)
                    expect(crossRight - middleOf(cross).x).toBeGreaterThanOrEqual(21.4)
                    expect(chip.y - ring.y - ring.height).toBeGreaterThanOrEqual(8)
                    // A finger's 44 px round the place ends where the chip begins.
                    expect(chip.y - middleOf(ring).y).toBeGreaterThanOrEqual(22)
                    for (const box of [chip, cross]) {
                        expect(markers.filter((marker) => meets(marker, box))).toEqual([])
                    }
                }
            }
        )
    }
})

describe('Contract, Follow-ups: the table under a board that asks', () => {
    it('R-4.7 keeps the place lit, so its board stays bright, with no chip and no cross of its own', () => {
        const target = reeveTarget('guild.merchant.track.master')
        const chip = strongestChip([reeveNote('merchant', 1)])
        const rest = [guildTarget('monk'), { role: 'dimmed' }] as const
        const offer: BoardOffer = {
            targets: new Map<BoardTarget, BoardTargetOffer>([
                [target, { role: 'lit', declines: true, ...(chip ? { chip } : {}) }],
                rest
            ]),
            dimsRest: true
        }
        const table = askedGrown(offer, target)
        expect(table.targets.get(target)).toEqual({ role: 'lit', grown: true })
        expect(table.targets.get(rest[0])).toBe(rest[1])
        expect(table.dimsRest).toBe(true)
        const elsewhere = reeveTarget('guild.monk.track.master')
        expect(askedGrown(offer, elsewhere)).toBe(offer)
        const nowhere = askedNowhere(offer, target)
        expect([...nowhere.targets]).toEqual([rest])
        expect(nowhere.dimsRest).toBe(false)
        expect(askedNowhere(offer, elsewhere)).toBe(offer)
    })
})
