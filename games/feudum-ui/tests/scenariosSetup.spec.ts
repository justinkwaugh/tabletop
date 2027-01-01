import { expect } from '@playwright/test'
import { holds } from '../src/lib/model/boxes.js'
import { HalfPixel, PointerInset } from '../src/lib/model/popupPlacement.js'
import { boxOf, cardStill, shot } from './helpers.js'
import { mapPlace } from './mapPlace.js'
import { EveryWidth, expectPressable, expectTargetSize, meets } from './pressable.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

declare global {
    interface Window {
        leavingPlaces?: {
            readonly popup: Set<string>
            readonly view: Set<string>
            readonly map: Set<string>
        }
    }
}

const StartingSpaces = [
    'space:space.badlands.1',
    'space:space.badlands.4',
    'space:space.desert.3',
    'space:space.desert.4',
    'space:space.forest.2',
    'space:space.forest.3'
] as const

scenario('S1 R-1.4.8 ChooseStartingGoods', 'setup-goods', async (table) => {
    const card = table.page.locator('[data-goods-card]')
    const good = (name: string) => card.locator(`[data-goods-choice="${name}"]`)
    const picked = (name: string) => card.locator(`[data-goods-choice="${name}"][data-picked]`)
    const asked = card.locator('[data-sulfur-to]')
    const keep = card.getByRole('button', { name: 'Keep the sulfur', exact: true })
    const toBarrel = card.getByRole('button', {
        name: 'Put the sulfur into the barrel',
        exact: true
    })
    const take = card.locator('[data-goods-take]')
    const goodsRow = () =>
        card.locator('[data-goods-choice]').evaluateAll((goods) =>
            goods.map((one) => {
                const { x, y } = one.getBoundingClientRect()
                return `${one.getAttribute('data-goods-choice')} ${Math.round(x)},${Math.round(y)}`
            })
        )

    await expect(take).toBeDisabled()
    await table.press(good('saltpeter'))
    const before = await goodsRow()
    await table.press(good('sulfur'))
    await expect(asked).toBeVisible()
    await expect(keep).toHaveText('Supply')
    await expect(keep).toHaveAttribute('aria-pressed', 'true')
    await expect(toBarrel).toHaveText('Barrel')
    await expect(toBarrel).toHaveAttribute('aria-pressed', 'false')
    await cardStill(card)
    const asking = await goodsRow()
    if (!table.phone) {
        expect(asking).toEqual(before)
    }

    await table.press(toBarrel)
    await table.press(good('food'))
    await expect(toBarrel).toHaveAttribute('aria-pressed', 'true')
    expect(await goodsRow()).toEqual(asking)
    await table.press(good('food'))
    await expect(take).toBeDisabled()
    await table.press(good('iron'))
    await expect(toBarrel).toHaveAttribute('aria-pressed', 'true')
    await expect(take).toHaveAccessibleName('Take saltpeter, sulfur (barrel), iron')
    await shot(table.page, 'starting-sulfur')

    await table.press(table.undo())
    await expect(picked('iron')).toHaveCount(0)
    await table.press(table.undo())
    await expect(picked('food')).toHaveCount(1)
    await table.press(table.undo())
    await expect(picked('food')).toHaveCount(0)
    await expect(toBarrel).toHaveAttribute('aria-pressed', 'true')
    await table.press(table.undo())
    await expect(keep).toHaveAttribute('aria-pressed', 'true')
    await table.press(table.undo())
    await expect(picked('sulfur')).toHaveCount(0)
    await expect(asked).toHaveCount(0)
    await expect(picked('saltpeter')).toHaveCount(1)

    await table.press(good('sulfur'))
    await table.press(good('food'))
    await table.press(toBarrel)
    const flights = await table.flightsOf(() => table.press(take))
    expect(flights).toEqual(['goods: food', 'goods: saltpeter', 'goods: sulfur'])
    const panel = await table.seatPanel('p1')
    await expect(panel.locator('[data-barrel]')).toHaveAttribute('data-barrel', '1')
    await table.closeSeatPanel()
    await expect(table.headerWaiting()).toHaveText('Waiting on Bram')
})

/** To the pixel, once the view has turned to its space. */
async function popupInView(table: ScenarioTable): Promise<readonly number[]> {
    await table.boardAtRest(table.popup())
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const { x, y, width, height } = await boxOf(table.popup())
    return [x - view.x, y - view.y, width, height].map(Math.round)
}

scenario('S2 R-1.4.9 PlaceStartingPawn, the space then the die', 'setup-pawn', async (table) => {
    await expect(table.panel().locator('[data-rows="characters"]')).toHaveCount(0)
    await expect(table.panel().getByText('On board', { exact: true })).toHaveCount(0)
    await expect(table.flowLine()).toHaveCount(0)
    await expect(table.spokenLine()).toHaveText('Place a pawn')
    await expect(table.spokenLine()).toHaveClass(/^sr-only/)
    expect(Object.keys(await table.litChips()).sort()).toEqual(StartingSpaces)
    expect(await table.mapDims()).toBe(true)

    await table.pressPick('space:space.desert.3')
    await expect(table.popup()).toBeVisible()
    await expect(table.popup()).toHaveAccessibleName('Who stands here?')
    await expect(table.popup().locator('[data-popup-heading]')).toHaveCount(0)
    await expect(table.popup().locator('[data-popup-dice] [data-die]')).toHaveCount(6)
    const knight = table.popup().locator('[data-row="Knight, master"]')
    await expect(knight.locator('[data-die="knight"] [data-badge]')).toHaveText('M')
    await expect(knight.locator('[data-die-caption]')).toHaveText('Knight')
    await expect(knight.locator('[data-die-caption]')).toBeVisible()
    await shot(table.page, 'pawn-popup')

    await table.pressBare()
    await expect(table.popup()).toHaveCount(0)
    await expect(table.undo()).toHaveCount(0)

    await table.pressPick('space:space.desert.3')
    await table.press(table.undo())
    await expect(table.popup()).toHaveCount(0)

    await table.pressPick('space:space.desert.3')
    const flights = await table.flightsOf(() => table.press(table.popupRow('Knight, master')))
    expect(flights).toEqual(["markers: Ana's influence marker, 1 star", "pawns: Ana's knight pawn"])
    await expect(table.popup()).toHaveCount(0)
    await expect(table.headerWaiting()).toHaveText('Waiting on Bram')
    expect(await table.piecesNamed('rank:')).toEqual(['rank:guild.knight.track.master'])

    await table.showSeat('p2')
    await table.pressPick('space:space.forest.2')
    await expect(table.popup()).toBeVisible()
    // On a phone (375 x 812) there is less room over Forest 2 than the popup is tall, so it stands
    // under it.
    await table.boardAtRest(table.popup())
    expect(await table.litUnderPopup()).toEqual([])
    if (table.phone) {
        const view = await boxOf(table.page.locator('[data-board-view]'))
        const space = await boxOf(table.pick('space:space.forest.2'))
        const popup = await boxOf(table.popup())
        expect(space.y - view.y).toBeLessThan(popup.height)
        expect(popup.y).toBeGreaterThanOrEqual(space.y + space.height)
        expect(popup.x).toBeGreaterThanOrEqual(view.x - 1)
        expect(popup.x + popup.width).toBeLessThanOrEqual(view.x + view.width + 1)
        expect(popup.y + popup.height).toBeLessThanOrEqual(view.y + view.height + 1)
    }
    await shot(table.page, 'pawn-popup-forest')
    await expect(table.popup().locator('[data-row="Knight, journeyman"] [data-badge]')).toHaveText(
        'J'
    )
    await table.press(table.popupRow('Knight, journeyman'))
    await expect(table.headerWaiting()).toHaveText('Waiting on Cleo')
})

scenario(
    'Contract, Pick framing: wherever a hand had left the table, the same press brings the table and its popup to the same place',
    'setup-pawn',
    async (table) => {
        const forest = table.pick('space:space.forest.2')
        await table.pressPick('space:space.forest.2')
        const stands = await popupInView(table)
        expect(await table.litUnderPopup()).toEqual([])
        for (const pan of [-60, 60]) {
            await table.press(table.undo())
            await table.boardAtRest()
            const rested = await boxOf(forest)
            await table.touchPan(pan, 0)
            expect(((await boxOf(forest)).x - rested.x) * Math.sign(pan)).toBeGreaterThan(20)
            await table.pressPick('space:space.forest.2')
            expect(await popupInView(table)).toEqual(stands)
            expect(await table.litUnderPopup()).toEqual([])
        }
    },
    ['phone']
)

async function pointerJoins(table: ScenarioTable, space: string) {
    const popup = await boxOf(table.popup())
    const pointer = await boxOf(table.popup().locator('[data-popup-pointer]'))
    const at = await boxOf(table.pick(space))
    const middle = { x: pointer.x + pointer.width / 2, y: pointer.y + pointer.height / 2 }
    const beside = popup.x >= at.x + at.width || popup.x + popup.width <= at.x
    const [along, popupStart, popupLength, spaceMiddle] = beside
        ? [middle.y, popup.y, popup.height, at.y + at.height / 2]
        : [middle.x, popup.x, popup.width, at.x + at.width / 2]
    // As level with the space's middle as the popup's round corners leave it.
    const level = Math.max(
        popupStart + PointerInset,
        Math.min(spaceMiddle, popupStart + popupLength - PointerInset)
    )
    const pastRight = pointer.x + pointer.width - popup.x - popup.width
    const pastFoot = pointer.y + pointer.height - popup.y - popup.height
    const pastEdge = beside
        ? at.x < popup.x
            ? popup.x - pointer.x
            : pastRight
        : at.y < popup.y
          ? popup.y - pointer.y
          : pastFoot
    return { offLevel: Math.abs(along - level), pastEdge }
}

async function tailJoins(table: ScenarioTable, space: string): Promise<boolean> {
    const tail = await boxOf(table.popup().locator('[data-popup-tail] .rim'))
    const { x, y, width, height } = await boxOf(table.pick(space))
    const ring = { x: x - 4, y: y - 4, width: width + 8, height: height + 8 }
    return meets(tail, await boxOf(table.popup())) && meets(tail, ring)
}

scenario(
    'S2 Contract, Setup: at each starting space the popup covers no other lit space, its pointer joins it to its own, and the map keeps its size',
    'setup-pawn',
    async (table) => {
        const { scale } = await mapPlace(table)
        const view = await boxOf(table.page.locator('[data-board-view]'))
        const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
        const sideways = height < 500 && width > height
        for (const space of StartingSpaces) {
            await table.pressPick(space)
            await expect(table.popup()).toBeVisible()
            await table.boardAtRest(table.popup())
            const covered = await table.litUnderPopup()
            expect(covered, space).toEqual([])
            const popup = await boxOf(table.popup())
            expect(holds(view, popup, HalfPixel), `${space}: the popup is whole in the view`).toBe(
                true
            )
            if (sideways) {
                expect(await tailJoins(table, space), `${space}: the tail joins them`).toBe(true)
            } else {
                const { offLevel, pastEdge } = await pointerJoins(table, space)
                // A ring's own box stands a pixel or two off its space's middle.
                expect(offLevel, `${space}: the pointer is level with it`).toBeLessThanOrEqual(2.5)
                expect(pastEdge, `${space}: the pointer comes out of the edge`).toBeGreaterThan(8)
            }
            const dice = table.popup().locator('[data-die]')
            await expect(dice).toHaveCount(6)
            await expectTargetSize(table, dice)
            await expectPressable(table, dice)
            expect((await mapPlace(table)).scale, `${space}: the map's size`).toBeCloseTo(scale, 3)
            await table.press(table.undo())
            await expect(table.popup()).toHaveCount(0)
            await table.boardAtRest()
        }
        await table.pressPick('space:space.forest.2')
        await table.boardAtRest(table.popup())
        await table.page.evaluate(() => {
            const seen = {
                popup: new Set<string>(),
                view: new Set<string>(),
                map: new Set<string>()
            }
            window.leavingPlaces = seen
            const look = () => {
                const popup = document.querySelector<HTMLElement>('[data-board-popup]')
                const map = document.querySelector('[data-board-surface]')
                if (popup) {
                    const { left, top } = popup.style
                    const tail = popup.querySelector<SVGElement>('[data-popup-tail]')
                    const edge = popup.dataset.popupEdge ?? tail?.dataset.popupTail
                    seen.popup.add(`${left} ${top} ${edge}`)
                }
                const view = document.querySelector('[data-board-view]')
                if (view) {
                    const { y, width, height } = view.getBoundingClientRect()
                    seen.view.add([y, width, height].map((n) => n.toFixed(1)).join(' '))
                }
                if (map) {
                    seen.map.add(map.getBoundingClientRect().width.toFixed(1))
                }
                requestAnimationFrame(look)
            }
            look()
        })
        await table.press(table.popupRow('Knight, master'))
        await expect(table.headerWaiting()).toHaveText('Waiting on Bram')
        await table.boardAtRest()
        const {
            popup,
            view: views,
            map
        } = await table.page.evaluate(() => ({
            popup: [...(window.leavingPlaces?.popup ?? [])],
            view: [...(window.leavingPlaces?.view ?? [])],
            map: [...(window.leavingPlaces?.map ?? [])]
        }))
        expect(popup, 'where the popup stood').toHaveLength(1)
        expect(views, "the board's view").toHaveLength(1)
        if (!sideways) {
            expect(map, "the map's width").toHaveLength(1)
        }
    },
    EveryWidth
)

scenario('S3 R-4.5 Rank badges follow the tracks', 'setup-third-knight', async (table) => {
    await table.pressPick('space:space.forest.2')
    const knight = table.popup().locator('[data-row^="Knight, "]')
    await expect(knight).toHaveAttribute('data-row', 'Knight, apprentice')
    await expect(knight.locator('[data-badge]')).toHaveText('A')
    await table.press(table.popupRow('Knight, apprentice'))
    await table.showSeat('p4')
    await table.pressPick('space:space.desert.3')
    await expect(knight).toHaveAttribute('data-row', 'Knight, no rank')
    await expect(knight.locator('[data-badge]')).toHaveText('–')
})
