import type { Locator } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType, type SpaceId } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { enlarged } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

const EverySize: readonly Width[] = [
    'desk',
    'laptop',
    'tablet',
    'phone',
    'upright',
    'sideways',
    'narrow'
]
const OneEach: readonly Width[] = ['desk', 'phone', 'sideways']
/** In px. */
const GlassRim = 5
/** A share of the piece's box, at each side. */
const Corner = 0.15

const Crowded = 'space.forest.2'
/** In px. */
const AcrossOf: Partial<Record<Width, number>> = { desk: 400, phone: 316, sideways: 230 }

const layerOf = (table: ScenarioTable) => table.page.locator('[data-table-layer="enlarged"]')
const glass = (table: ScenarioTable) => table.page.locator('[data-enlarged="space"]')
const fan = (table: ScenarioTable) => table.page.locator('[data-enlarged="stack"]')
const disc = (table: ScenarioTable, spaceId: string) =>
    table.page.locator(`[data-board-surface] [data-open-site="${spaceId}"]`)
const stack = (table: ScenarioTable, region: string) =>
    table.page.locator(`[data-open-stack="${region}"]`)

const untouched = (table: ScenarioTable) =>
    table.page.evaluate(() =>
        JSON.stringify([
            window.feudumSession.gameState,
            window.feudumSession.playedControls,
            window.feudumFixture.host.actions.length
        ])
    )

async function openGlass(table: ScenarioTable, spaceId: string): Promise<BoundingBox> {
    await table.press(disc(table, spaceId))
    await expect(glass(table)).toBeVisible()
    await table.grown(glass(table))
    return boxOf(glass(table))
}

async function putBack(table: ScenarioTable): Promise<void> {
    await table.page.keyboard.press('Escape')
    await expect(enlarged(table.page)).toHaveCount(0)
}

/** By the name the board draws it under. */
const standingOn = (table: ScenarioTable, spaceId: string) =>
    table.page.evaluate((id) => {
        const { players, monsters, spaces } = window.feudumSession.gameState
        const [space] = Object.entries(spaces).flatMap(([key, one]) => (key === id ? [one] : []))
        const { ruler, serf, landscape, goods, vessels } = space
        return [
            ...players.flatMap(({ playerId, pawns }) =>
                pawns.flatMap(({ n, spaceId }) => (spaceId === id ? [`pawn:${playerId}:${n}`] : []))
            ),
            ...Object.entries(monsters).flatMap(([monster, { spaceId }]) =>
                spaceId === id ? [`monster:${monster}`] : []
            ),
            ...(ruler ? [`marker:${id}:ruler`] : []),
            ...(ruler?.subject ? [`marker:${id}:subject`] : []),
            ...(serf ? [`marker:${id}:serf`] : []),
            ...(landscape ? [`landscape:${id}`] : []),
            ...Object.entries(goods).flatMap(([good, count]) =>
                count > 0 ? [`good:${id}:${good}`] : []
            ),
            ...Object.entries(vessels).flatMap(([vessel, count]) =>
                count > 0 ? [`vessel:${id}:${vessel}`] : []
            )
        ].toSorted()
    }, spaceId)

/** By their own boxes but for the corners no piece fills. */
async function shownIn(table: ScenarioTable, at: BoundingBox) {
    const middle = { x: at.x + at.width / 2, y: at.y + at.height / 2 }
    const copies = await glass(table)
        .locator('[data-copied]')
        .evaluateAll((all) =>
            all.map((copy) => {
                const { x, y, width, height } = copy.getBoundingClientRect()
                return { name: copy.getAttribute('data-copied') ?? '', x, y, width, height }
            })
        )
    const inside = at.width / 2 - GlassRim
    const reaches = copies.map(({ name, x, y, width, height }) => {
        const across = [x + width * Corner - middle.x, x + width * (1 - Corner) - middle.x]
        const down = [y + height * Corner - middle.y, y + height * (1 - Corner) - middle.y]
        const farthest = Math.hypot(
            Math.max(...across.map(Math.abs)),
            Math.max(...down.map(Math.abs))
        )
        const nearest = Math.hypot(
            across[0] * across[1] < 0 ? 0 : Math.min(...across.map(Math.abs)),
            down[0] * down[1] < 0 ? 0 : Math.min(...down.map(Math.abs))
        )
        return { name, farthest, nearest }
    })
    const round = reaches.filter(({ farthest }) => farthest <= inside).map(({ name }) => name)
    const cut = reaches
        .filter(({ farthest, nearest }) => farthest > inside && nearest < inside)
        .map(({ name }) => name)
    const tray = await glass(table)
        .locator('[data-tray-piece]')
        .evaluateAll((all) => all.map((piece) => piece.getAttribute('data-tray-piece') ?? ''))
    return { round, cut, tray }
}

function expectWithin(inner: BoundingBox, outer: BoundingBox, what: string) {
    expect(inner.x, what).toBeGreaterThanOrEqual(outer.x)
    expect(inner.y, what).toBeGreaterThanOrEqual(outer.y)
    expect(inner.x + inner.width, what).toBeLessThanOrEqual(outer.x + outer.width)
    expect(inner.y + inner.height, what).toBeLessThanOrEqual(outer.y + outer.height)
}

async function roomOf(table: ScenarioTable): Promise<BoundingBox> {
    const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
    const plate = await boxOf(table.page.locator('[data-own-plate]').first())
    const y = plate.y + plate.height
    return { x: 0, y, width, height: height - y }
}

async function standOn(table: ScenarioTable, spaceId: SpaceId): Promise<void> {
    await table.page.evaluate(async (to) => {
        const fixture = window.feudumFixture
        fixture.host.edit((state) => {
            for (const pawn of state.getPlayerState(fixture.seat).pawns) {
                pawn.character ??= 'farmer'
                pawn.spaceId = to
            }
        })
        await fixture.reload()
    }, spaceId)
    await table.boardAtRest()
}

async function expectGlassWhole(table: ScenarioTable, spaceId: string): Promise<void> {
    await table.panTo(disc(table, spaceId))
    const map = await mapPlace(table)
    const at = await openGlass(table, spaceId)
    const room = await roomOf(table)
    expectWithin(at, room, `the glass over ${spaceId}`)
    const tray = glass(table).locator('[data-tray]')
    if ((await tray.count()) > 0) {
        expectWithin(await boxOf(tray), room, `the tray of ${spaceId}`)
    }
    const { round, cut, tray: lent } = await shownIn(table, at)
    const standing = await standingOn(table, spaceId)
    expect(
        cut.filter((name) => standing.includes(name)),
        `cut by the rim at ${spaceId}`
    ).toEqual([])
    const shown = [...round, ...lent].filter((name) => standing.includes(name))
    expect(shown.toSorted(), spaceId).toEqual(standing)
    await putBack(table)
    expect(await mapPlace(table)).toEqual(map)
}

scenario(
    'R-4.1 the glass and its tray are whole in the page, and every piece on the space is in one of them, once',
    'pieces-to-read',
    async (table) => {
        const before = await untouched(table)
        const { tended, feuda } = await table.page.evaluate(() => {
            const spaces = Object.entries(window.feudumSession.gameState.spaces)
            return {
                tended: spaces.flatMap(([id, { landscape }]) => (landscape ? [id] : [])),
                feuda: spaces.flatMap(([id, { location }]) =>
                    location.discId.startsWith('disc.feudum') ? [id] : []
                )
            }
        })
        expect(tended.length).toBeGreaterThan(1)
        expect(feuda.length).toBeGreaterThan(0)
        for (const spaceId of new Set([Crowded, ...tended, ...feuda])) {
            await expectGlassWhole(table, spaceId)
        }
        expect(await untouched(table)).toBe(before)
    },
    EverySize
)

scenario(
    'R-4.1 so are they over a space at each edge of the map, with a seat’s pawns on it',
    'pieces-to-read',
    async (table) => {
        for (const spaceId of [
            'space.sea.2',
            'space.badlands.1',
            'space.desert.2',
            'space.mountain.2'
        ] as const) {
            await standOn(table, spaceId)
            await expectGlassWhole(table, spaceId)
        }
    },
    EverySize
)

scenario(
    'R-4.1 so are they with the space full and more left there than the round holds, by the map’s edge and inland',
    'pieces-to-read',
    async (table) => {
        const loads = [
            { goods: ['iron', 'food', 'wood'], vessels: ['flying-machine'] },
            { goods: [], vessels: ['ship', 'submersible', 'flying-machine'] }
        ] as const
        for (const load of loads) {
            for (const spaceId of ['space.sea.2', 'space.mountain.2', 'space.desert.4'] as const) {
                await table.page.evaluate(
                    async ([to, { goods, vessels }]) => {
                        const fixture = window.feudumFixture
                        fixture.host.edit((state) => {
                            const pawns = state.players.flatMap((player) => player.pawns)
                            for (const pawn of pawns.filter(({ spaceId }) => spaceId === to)) {
                                delete pawn.spaceId
                                delete pawn.character
                            }
                            for (const pawn of pawns.slice(0, 4)) {
                                pawn.character ??= 'farmer'
                                pawn.spaceId = to
                            }
                            const space = state.spaces[to]
                            for (const good of ['iron', 'food', 'wood', 'sulfur'] as const) {
                                space.goods[good] = 0
                            }
                            for (const good of goods) {
                                space.goods[good] = 1
                            }
                            for (const vessel of vessels) {
                                space.vessels[vessel] = 2
                            }
                        })
                        await fixture.reload()
                    },
                    [spaceId, load] as const
                )
                await table.boardAtRest()
                await expectGlassWhole(table, spaceId)
            }
        }
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'the glass is round, as wide as the contract has it, over the space it shows, and its tray holds what the map counts',
    'pieces-to-read',
    async (table) => {
        const at = await openGlass(table, Crowded)
        const { width } = table.page.viewportSize() ?? { width: 0 }
        const [size] = Object.entries(AcrossOf).flatMap(([name, across]) =>
            (name === 'desk' && width === 1440) ||
            (name === 'phone' && width === 375) ||
            (name === 'sideways' && width === 812)
                ? [across]
                : []
        )
        expect(at.width).toBeCloseTo(size, 0)
        expect(at.height).toBeCloseTo(at.width, 0)
        const { tray } = await shownIn(table, at)
        const counted = await table.page.evaluate(() =>
            [
                ...document.querySelectorAll('[data-board-surface] [data-layer="pieces"] text')
            ].flatMap(({ textContent }) => (textContent?.startsWith('+') ? [textContent] : []))
        )
        expect(counted).toContain(`+${tray.length}`)
        expect(tray.at(-1)).toBe('monster:behemoth')
        await expect(
            glass(table).locator('[data-tray-piece="monster:behemoth"] [aria-label]')
        ).toHaveAttribute('aria-label', "Esme's behemoth")
        await expect(table.page.locator('[data-board-view]').getByText('×')).toHaveCount(0)
    },
    OneEach
)

scenario(
    'nothing in the glass is a press or takes the focus, a screen reader hears its words, and any press puts it back alone',
    'pieces-to-read',
    async (table) => {
        const before = await untouched(table)
        await openGlass(table, Crowded)
        await expect(layerOf(table)).toHaveAccessibleName('Forest outpost, ruled by Ana')
        await expect(glass(table)).toHaveAccessibleDescription(
            /Ruler: Ana\. .*Ana: Farmer, Knight\. .*Behemoth: Esme\..*Abandoned: ship\./
        )
        await expect(
            glass(table).locator(
                'button, a, [tabindex], [role="button"], [data-world], [data-motion]'
            )
        ).toHaveCount(0)
        for (let press = 0; press < 3; press += 1) {
            await table.page.keyboard.press('Tab')
            await expect(glass(table)).toBeFocused()
        }
        const { x, y, width, height } = await boxOf(glass(table))
        const touch = table.phone
            ? table.page.touchscreen.tap.bind(table.page.touchscreen)
            : undefined
        const pressAt = (at: { x: number; y: number }) =>
            touch ? touch(at.x, at.y) : table.page.mouse.click(at.x, at.y)
        await pressAt({ x: x + width / 2, y: y + height / 2 })
        await expect(enlarged(table.page)).toHaveCount(0)

        await openGlass(table, Crowded)
        const outside = await boxOf(table.page.locator('[data-own-plate]').first())
        await pressAt({ x: outside.x + 20, y: outside.y + outside.height / 2 })
        await expect(enlarged(table.page)).toHaveCount(0)
        await expect(table.page.locator('[data-table-layer]')).toHaveCount(0)
        expect(await untouched(table)).toBe(before)
    },
    OneEach
)

scenario(
    'by the keyboard a space opens, Enter puts it back and the focus goes home to it',
    'pieces-to-read',
    async (table) => {
        await disc(table, Crowded).focus()
        await table.page.keyboard.press('Enter')
        await expect(glass(table)).toBeFocused()
        await table.grown(glass(table))
        await table.page.keyboard.press('Enter')
        await expect(enlarged(table.page)).toHaveCount(0)
        await expect(disc(table, Crowded)).toBeFocused()
    },
    ['desk']
)

scenario(
    'a pointer over a space opens nothing',
    'pieces-to-read',
    async (table) => {
        for (const spaceId of [Crowded, 'space.desert.1']) {
            await disc(table, spaceId).hover()
            await table.page.waitForTimeout(400)
            await expect(table.page.locator('[data-table-layer]')).toHaveCount(0)
        }
    },
    ['desk']
)

scenario(
    'R-3.7.1 a lit space’s press is the pick’s and opens no glass; an unlit one’s opens it and leaves the pick as it was',
    'move-last-step-farmer',
    async (table) => {
        await table.playCard('Move')
        await table.boardAtRest()
        const lit = await table
            .lit()
            .evaluateAll((all) => all.map((pick) => pick.getAttribute('data-pick') ?? ''))
        const [space] = lit.filter((target) => target.startsWith('space:'))
        assertExists(space, 'R-3.7.1 A Move lights a space')
        const offer = () =>
            table.page.evaluate(() =>
                JSON.stringify(
                    [...window.feudumSession.boardOffer.targets].map(([, { role }]) => role)
                )
            )
        const [plain] = await table.page
            .locator('[data-board-surface] [data-open-site]')
            .evaluateAll((all) => all.map((one) => one.getAttribute('data-open-site') ?? ''))
        if (plain) {
            const asked = await offer()
            await openGlass(table, plain)
            await putBack(table)
            expect(await offer()).toBe(asked)
        }
        await table.pressPick(space)
        await expect(enlarged(table.page)).toHaveCount(0)
    },
    OneEach
)

scenario(
    'R-3.7.1 a pawn that sets off while the glass is over its space goes over the map, and none in the glass moves',
    'move-last-step-farmer',
    async (table) => {
        const from = await table.page.evaluate(
            () => window.feudumFixture.host.state.players[0].pawns[0].spaceId
        )
        assertExists(from, 'The pawn stands on a space')
        await openGlass(table, from)
        const { round } = await shownIn(table, await boxOf(glass(table)))
        expect(round).toContain('pawn:p1:1')
        const flights = await table.flightsOf(() =>
            table.another('p1', {
                type: ActionType.Move,
                steps: [
                    {
                        piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                        to: 'space.badlands.1',
                        medium: 'road'
                    }
                ]
            })
        )
        expect(flights.some((flight) => flight.includes('pawn'))).toBe(true)
        await expect(glass(table)).toBeVisible()
        await expect(glass(table).locator('[data-motion], [data-world]')).toHaveCount(0)
        const { round: after } = await shownIn(table, await boxOf(glass(table)))
        expect(after).not.toContain('pawn:p1:1')
    },
    OneEach
)

scenario(
    'R-3.7.1 a pawn on its way to the space is not in the glass until it is there',
    'move-last-step-farmer',
    async (table) => {
        const to = 'space.badlands.1'
        await openGlass(table, to)
        await table.page.evaluate(() => {
            const seen: string[] = []
            Object.assign(window, { feudumGlassSeen: seen })
            const placeOf = (one: Element | null) => one?.getAttribute('transform')
            const inGlass = () => document.querySelector('[data-copied="pawn:p1:1"]')
            const from = placeOf(inGlass())
            const sample = () => {
                const onMap = document.querySelector('[data-world="pawn:p1:1"]')
                const lands = onMap?.getAttribute('data-space') === 'space.badlands.1'
                const waits = placeOf(inGlass()) === from
                const flies = onMap?.querySelector('[data-motion]')?.hasAttribute('transform')
                seen.push(
                    `${lands ? 'there' : flies ? 'flying' : 'away'}, the glass's ${waits ? 'waits' : 'has come'}`
                )
                requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
        })
        await table.another('p1', {
            type: ActionType.Move,
            steps: [{ piece: { kind: 'pawn', playerId: 'p1', n: 1 }, to, medium: 'road' }]
        })
        await table.settled()
        await expect(glass(table).locator('[data-copied="pawn:p1:1"]')).toHaveCount(1)
        const seen = await table.page.evaluate(() => Reflect.get(window, 'feudumGlassSeen'))
        expect(new Set(seen)).toEqual(
            new Set([
                "away, the glass's waits",
                "flying, the glass's waits",
                "there, the glass's has come"
            ])
        )
    },
    ['desk', 'phone']
)

scenario(
    'an open popup stands where and as it was once a glass opened over it is put back',
    'cards-improve-town',
    async (table) => {
        await table.playCard('Improve')
        await table.boardAtRest()
        await table.pressPick('space:space.forest.3')
        const popup = table.popup()
        await expect(popup).toBeVisible()
        await table.boardAtRest(popup)
        const stood = await boxOf(popup)
        await popup.evaluate((box) => Object.assign(window, { feudumPopup: box }))
        const plain = table.page.locator('[data-board-surface] [data-open-site]')
        const [unlit] = await plain.evaluateAll((all) =>
            all.map((one) => one.getAttribute('data-open-site') ?? '')
        )
        // Sent to the disc itself, so the map is not panned to it.
        await disc(table, unlit).dispatchEvent('click')
        await table.grown(glass(table))
        await expect(popup).toBeHidden()
        await putBack(table)
        await expect(popup).toBeVisible()
        expect(await popup.evaluate((box) => Reflect.get(window, 'feudumPopup') === box)).toBe(true)
        expect(await boxOf(popup)).toEqual(stood)
    },
    OneEach
)

scenario(
    'a pick that begins under an open glass, and then a page of another size, leave it over its space',
    'move-last-step-farmer',
    async (table) => {
        const space = 'space.badlands.1'
        const before = await openGlass(table, space)
        await table.page.evaluate(() => window.feudumSession.playFromHand('move'))
        await expect(disc(table, space)).toHaveCount(0)
        const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
        await table.page.setViewportSize({ width, height: height - 10 })
        await table.page.waitForTimeout(200)
        await expect(glass(table)).toBeVisible()
        const now = await boxOf(glass(table))
        expect(Math.abs(now.x - before.x)).toBeLessThan(2)
        expect(Math.abs(now.y - before.y)).toBeLessThan(12)
    },
    ['desk']
)

scenario(
    'in History the glass shows the space as it was at the step shown',
    'move-last-step-farmer',
    async (table) => {
        const to = 'space.badlands.1'
        await table.another('p1', {
            type: ActionType.Move,
            steps: [{ piece: { kind: 'pawn', playerId: 'p1', n: 1 }, to, medium: 'road' }]
        })
        await table.settled()
        const places = async () => {
            await openGlass(table, to)
            const placed = await table.page.evaluate(() =>
                ['[data-world="pawn:p1:1"]', '[data-copied="pawn:p1:1"]'].map((one) =>
                    document.querySelector(one)?.getAttribute('transform')
                )
            )
            await putBack(table)
            return placed
        }
        const [there, copiedThere] = await places()
        expect(copiedThere).toBe(there)
        const pawnAt = () =>
            table.page.locator('[data-world="pawn:p1:1"]').getAttribute('transform')
        await expect(async () => {
            await table.page.evaluate(() => window.feudumSession.history.goToPreviousAction())
            await table.settled()
            expect(await pawnAt()).not.toBe(there)
        }).toPass()
        const [before, copiedBefore] = await places()
        expect(before).not.toBe(there)
        expect(copiedBefore).toBe(before)
    },
    ['desk']
)

const Epochs = {
    1: 'The forest stack: 1 of epoch 4',
    2: 'The forest stack: 1 of epoch 3, 1 of epoch 4',
    3: 'The forest stack: 1 of epoch 2, 1 of epoch 3, 1 of epoch 4'
} as const

async function leaveOnStack(table: ScenarioTable, tiles: number): Promise<void> {
    await table.page.evaluate(async (left) => {
        const fixture = window.feudumFixture
        fixture.host.edit((state) => {
            state.regionStacks.forest = left > 0 ? state.regionStacks.forest.slice(-left) : []
        })
        await fixture.reload()
    }, tiles)
    await table.boardAtRest()
}

scenario(
    'R-4.3.1 a stack’s tiles fan out over it, lowest epoch first, whole in the page, and tell their epochs alone',
    'pieces-to-read',
    async (table) => {
        const landscapes = await table.page.evaluate(() => [
            ...new Set(Object.values(window.feudumFixture.host.state.tileLandscapes).map(String))
        ])
        const ids = await table.page.evaluate(
            () => window.feudumFixture.host.state.regionStacks.forest
        )
        for (const count of [3, 2, 1] as const) {
            await leaveOnStack(table, count)
            const place = stack(table, 'forest')
            await table.press(place)
            await expect(fan(table)).toBeVisible()
            await table.grown(fan(table))
            await expect(layerOf(table)).toHaveAccessibleName(Epochs[count])
            const tiles = fan(table).locator('[data-fan-tile]')
            await expect(tiles).toHaveCount(count)
            const epochs = await tiles.evaluateAll((all) =>
                all.map((tile) => Number(tile.getAttribute('data-fan-tile')))
            )
            expect(epochs).toEqual(epochs.toSorted())
            const [at, from] = await Promise.all([boxOf(fan(table)), boxOf(place)])
            expectWithin(at, await roomOf(table), 'the fan')
            expect(at.y + at.height).toBeLessThan(from.y)
            const html = await layerOf(table).evaluate(({ outerHTML }) => outerHTML)
            for (const secret of [...landscapes, ...ids, 'tile.forest', '×', 'Close']) {
                expect(html).not.toContain(secret)
            }
            await expect(layerOf(table).locator('button')).toHaveCount(2)
            await putBack(table)
        }
    },
    EverySize
)

scenario(
    'an empty stack opens nothing',
    'pieces-to-read',
    async (table) => {
        await leaveOnStack(table, 0)
        await expect(stack(table, 'forest')).toHaveCount(0)
        const held = await table.page.evaluate(() =>
            Object.entries(window.feudumFixture.host.state.regionStacks).flatMap(
                ([region, tiles]) => (tiles.length > 0 ? [region] : [])
            )
        )
        expect(held.length).toBeGreaterThan(0)
        for (const region of held) {
            await expect(stack(table, region)).toHaveCount(1)
        }
        await expect(table.page.locator('[data-open-stack]')).toHaveCount(held.length)
    },
    ['desk', 'phone']
)

async function pressTwice(table: ScenarioTable, target: Locator): Promise<void> {
    await table.boardAtRest(target)
    if ((await target.boundingBox()) !== null && table.phone) {
        await table.panTo(target)
    }
    const { x, y, width, height } = await boxOf(target)
    const at = [x + width / 2, y + height / 2] as const
    for (let press = 0; press < 2; press += 1) {
        await (table.phone ? table.page.touchscreen.tap(...at) : table.page.mouse.click(...at))
    }
    await table.settled()
}

scenario(
    'two quick presses on a space or a stack never open full screen',
    'pieces-to-read',
    async (table) => {
        for (const target of [disc(table, Crowded), stack(table, 'forest')]) {
            await pressTwice(table, target)
            await expect(
                table.page.getByRole('button', { name: 'Enter full screen' })
            ).toBeVisible()
            await table.page.keyboard.press('Escape')
            await expect(enlarged(table.page)).toHaveCount(0)
        }
    },
    OneEach
)

scenario(
    'in full screen the glass and a stack’s fan open inside it, and Escape puts them back before it leaves',
    'pieces-to-read',
    async (table) => {
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        const leave = table.page.getByRole('button', { name: 'Exit full screen' })
        await expect(leave).toBeVisible()
        await expectGlassWhole(table, Crowded)
        await expect(leave).toBeVisible()
        const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
        if (table.phone && width < height && width < 500) {
            // The hand's strip lies over an upright phone's stacks there, so the key opens it.
            await stack(table, 'forest').focus()
            await table.page.keyboard.press('Enter')
        } else {
            await table.press(stack(table, 'forest'))
        }
        await table.grown(fan(table))
        expectWithin(await boxOf(fan(table)), await roomOf(table), 'the fan')
        await putBack(table)
        await expect(leave).toBeVisible()
    },
    EverySize
)

scenario(
    'with less motion the glass stands at once',
    'pieces-to-read',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        await table.press(disc(table, Crowded))
        await expect(glass(table)).toBeVisible()
        expect(await glass(table).evaluate((piece) => piece.getAnimations().length)).toBe(0)
    },
    ['desk', 'phone']
)
