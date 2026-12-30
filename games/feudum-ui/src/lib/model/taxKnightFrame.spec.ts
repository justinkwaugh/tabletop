import { assertExists, type BoundingBox, type RectangleDimensions } from '@tabletop/common'
import { HydratedFeudumGameState, Spaces, type SpaceId } from '@tabletop/feudum'
import { addPawn } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { atPlayingCards, ruleTown } from '$lib/testing/turnTable.js'
import { TableArea } from '$lib/utils/boardGeometry.js'
import { sizedOffer } from './boardChrome.js'
import { BoardFocus } from './boardFocus.svelte.js'
import { CornerRowHeight, CornerRowWidth } from './viewEdges.js'
import { pickFrameOf, pickPlaceOf, type PickFrame } from './pickFrame.js'
import { restScaleOf } from './restScale.js'
import type { ScrollEnd } from './boardFocusSetting.js'
import type { BoardOffer } from './boardOffer.js'
import { chipSizesAt, PlainSizes, type ChipSizes } from './chipSize.js'
import { litBoxes } from './litBoxes.js'
import type { ViewRoom } from './packedChips.js'
import type { PhoneHold } from './phoneLayout.svelte.js'
import { chipsClear, packedOffer } from './spaceChips.js'
import type { TaxScroll } from './taxScroll.js'
import {
    taxScrollAtHead,
    taxScrollPlace,
    taxScrollRoomOf,
    type TaxScrollRoom
} from './taxScrollPlace.js'

interface Phone {
    readonly name: string
    readonly hold: PhoneHold
    readonly view: RectangleDimensions
    readonly strip: number
    readonly low: ScrollEnd
}

const Phones: readonly Phone[] = [
    { name: 'upright', hold: 'upright', view: { width: 330, height: 488 }, strip: 0, low: 'head' },
    {
        name: 'held sideways',
        hold: 'sideways',
        view: { width: 468, height: 210 },
        strip: 0,
        low: 'head'
    },
    {
        name: 'held sideways, narrow',
        hold: 'sideways',
        view: { width: 323, height: 181 },
        strip: 0,
        low: 'foot'
    },
    {
        name: 'upright in full screen',
        hold: 'upright',
        view: { width: 359, height: 748 },
        strip: 187,
        low: 'head'
    },
    {
        name: 'held sideways in full screen',
        hold: 'sideways',
        view: { width: 796, height: 311 },
        strip: 101,
        low: 'head'
    }
]

interface Shown {
    /** In the view's px. */
    readonly knight: BoundingBox
    readonly scroll: BoundingBox
    readonly zoomRow: BoundingBox
    readonly end: ScrollEnd
    readonly table: { readonly head: number; readonly foot: number }
}

const meets = (a: BoundingBox, b: BoundingBox) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

describe('R-3.12-H1 Contract, Playing a card: a phone frames the asked Knight clear of the Tax’s scroll', () => {
    let host: FeudumHost
    let state: HydratedFeudumGameState
    let offer: BoardOffer
    let seat: string

    beforeAll(async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined)
        const table = await atPlayingCards(['tax', 'move'])
        host = table.host
        seat = table.seat
        host.edit((edited) => {
            addPawn(edited, seat, 'knight', ruleTown(edited, seat))
            edited.recomputeRanks()
        })
        const session = await host.openSeat(seat)
        await session.playFromHand('tax')
        flushSync()
        await settled(session)
        state = session.gameState
        offer = session.boardOffer
    })

    afterAll(() => {
        host.close()
        vi.restoreAllMocks()
    })

    function stateAt(spaceId: SpaceId): HydratedFeudumGameState {
        const moved = new HydratedFeudumGameState(structuredClone(state.dehydrate()))
        const knight = moved
            .getPlayerState(seat)
            .pawns.find(({ character }) => character === 'knight')
        assertExists(knight, 'The Knight stands on the map')
        knight.spaceId = spaceId
        return moved
    }

    function shownAt(spaceId: SpaceId, places: number, { hold, view, strip }: Phone): Shown {
        const at = stateAt(spaceId)
        const drawn = (sizes: ChipSizes, overTheMap = false) =>
            packedOffer(at, sizedOffer(offer, sizes), overTheMap)
        const sizesAt = (scale: number, room?: ViewRoom) =>
            chipSizesAt(scale, true, hold === 'sideways', room)
        const plain = pickFrameOf(at, drawn(PlainSizes))
        assertExists(plain, 'The Knight is framed')
        const frame: PickFrame = {
            ...plain,
            at: (scale, room) => pickFrameOf(at, drawn(sizesAt(scale, room)))?.rect ?? plain.rect,
            clear: (scale, room) => {
                const each = drawn(sizesAt(scale, room))
                return (!room || each.packed !== undefined) && chipsClear(at, each)
            },
            place: (scale) => pickPlaceOf(at, drawn(sizesAt(scale)))
        }
        const scroll: TaxScroll = {
            places: Spaces.slice(0, places).map(({ id }, index) => ({
                spaceId: id,
                kind: 'town',
                shillings: index === 0 ? 2 : 1
            })),
            total: places + 1,
            askedAt: spaceId
        }
        const room: TaxScrollRoom = { view, hold, strip, deskScale: 0 }
        const low = taxScrollPlace(scroll, room)
        const focused: { rect: BoundingBox; maxScale: number; align?: 'top' }[] = []
        const chips: ChipSizes[] = []
        const focus = new BoardFocus({
            view: () => ({
                focusRect: (rect, { maxScale, align }) => focused.push({ rect, maxScale, align }),
                fitToContent: () => undefined
            }),
            restScale: () => restScaleOf(view, hold),
            viewSize: () => view,
            held: () =>
                hold === 'sideways'
                    ? { scale: restScaleOf(view, hold), actions: 0, pawns: [] }
                    : undefined,
            scrollRoom: () => taxScrollRoomOf(low, room),
            animate: () => false,
            pickFrame: () => frame,
            restsAt: (scale, packed) => chips.push(sizesAt(scale, packed))
        })
        focus.settle()
        const [framed] = focused
        const [sizes] = chips
        assertExists(framed, 'The view moves to the Knight')
        assertExists(sizes, 'Its chip takes its size')
        const { rect, maxScale, align } = framed
        const scale = Math.min(
            (view.width - 24) / rect.width,
            (view.height - 24) / rect.height,
            maxScale,
            1
        )
        const inView = ({ x, y, width, height }: BoundingBox): BoundingBox => ({
            x: view.width / 2 + (x - TableArea.x - rect.x - rect.width / 2) * scale,
            y:
                align === 'top'
                    ? (y - TableArea.y - rect.y) * scale
                    : view.height / 2 + (y - TableArea.y - rect.y - rect.height / 2) * scale,
            width: width * scale,
            height: height * scale
        })
        const [knight] = litBoxes(at, drawn(sizes, true))
        assertExists(knight, 'The Knight is lit')
        const stands = focus.scrollEnd === 'head' ? taxScrollAtHead(low, room) : low
        const table = inView(TableArea)
        return {
            knight: inView(knight.box),
            scroll: {
                x: stands.left,
                y: view.height - stands.foot - stands.height,
                width: stands.width,
                height: stands.height
            },
            zoomRow: {
                x: 0,
                y: view.height - CornerRowHeight,
                width: CornerRowWidth,
                height: CornerRowHeight
            },
            end: focus.scrollEnd,
            table: { head: table.y, foot: table.y + table.height }
        }
    }

    describe.each(Phones)('$name', (phone) => {
        it.each([3, 5, 6, 7])(
            'wherever the Knight stands, a scroll of %i places covers neither it, its chip nor the zoom row, and the table stays under the view’s foot',
            (places) => {
                const faults = Spaces.flatMap(({ id }) => {
                    const { knight, scroll, zoomRow, table, end } = shownAt(id, places, phone)
                    const { width, height } = phone.view
                    const strip = height - phone.strip
                    const tall = table.foot - table.head >= height
                    // Full screen's strip lies over the view's foot; elsewhere the view ends with
                    // the table. Held sideways the map can't grow to reach on under the strip.
                    const tableFoot = phone.hold === 'sideways' ? strip : height
                    const wrong = {
                        'the scroll covers the Knight': meets(knight, scroll),
                        'the zoom row covers the Knight': meets(knight, zoomRow),
                        'the strip covers the Knight': knight.y + knight.height > strip + 0.5,
                        'the scroll covers the zoom row': meets(scroll, zoomRow),
                        'the Knight is cut':
                            knight.x < -0.5 ||
                            knight.y < -0.5 ||
                            knight.x + knight.width > width + 0.5 ||
                            knight.y + knight.height > height + 0.5,
                        'the table ends over the view’s foot': tall && table.foot < tableFoot - 0.5,
                        'the table starts under the view’s head': tall && table.head > 0.5
                    }
                    const stands = [table.head, table.foot, knight.y, knight.y + knight.height]
                    return Object.entries(wrong).flatMap(([fault, found]) =>
                        found ? [`${id}, the scroll at the ${end}: ${fault} (${stands})`] : []
                    )
                })
                expect(faults).toEqual([])
            }
        )

        it('the scroll goes to the view’s head only for a Knight that stands too low for it', () => {
            expect(shownAt('space.desert.2', 5, phone).end).toBe(phone.low)
            expect(shownAt('space.forest.2', 5, phone).end).toBe('foot')
        })
    })
})
