import { assertExists, type BoundingBox } from '@tabletop/common'
import { Charters, type SpaceId, type WritId } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { enlarged, seatLayer, ZoomRow } from './locators.js'
import { edgeGlow, edgePast, mapPlace } from './mapPlace.js'
import { meets } from './pressable.js'
import { openFixture, scenario, type ScenarioTable, type Width } from './scenarioTable.js'
import { bringWrit, holdWrits, putBack, readWrit } from './writSteps.js'

const OneEach: readonly Width[] = ['desk', 'phone', 'sideways']
const Kingdoms = Charters.filter((charter) => charter.kind === 'kingdom')
const Central = 'writ.charter.central-kingdom' as const
const Beside = 'writ.mandate.4' as const
/** Its ladder is shorter than the central one's. */
const Isolated = 'writ.charter.isolated-kingdom' as const

const layerOf = (table: ScenarioTable) => table.page.locator('[data-table-layer="enlarged"]')
const ladderOf = (table: ScenarioTable) => layerOf(table).locator('[data-read-ladder]')
const rings = (table: ScenarioTable) => table.page.locator('[data-board-surface] [data-space-ring]')
const whiteRings = (table: ScenarioTable) => rings(table).locator('circle:last-child')
const next = (table: ScenarioTable) => layerOf(table).locator('[data-read-step="1"]')

const ringed = (table: ScenarioTable) =>
    rings(table).evaluateAll((all) =>
        all.map((ring) => ring.getAttribute('data-space-ring') ?? '').toSorted()
    )

/** R-4.3-H3 */
async function holdNoTile(table: ScenarioTable): Promise<void> {
    await table.page.evaluate(async () => {
        const fixture = window.feudumFixture
        fixture.host.edit((state) => {
            state.getPlayerState(fixture.seat).regionTiles = []
        })
        await fixture.reload()
    })
    await table.boardAtRest()
}

async function ruleOnly(
    table: ScenarioTable,
    ruled: readonly SpaceId[],
    of: readonly SpaceId[]
): Promise<void> {
    await table.page.evaluate(
        async ({ mine, all }) => {
            const fixture = window.feudumFixture
            fixture.host.edit((state) => {
                for (const spaceId of all) {
                    state.spaces[spaceId].ruler = {
                        playerId: mine.includes(spaceId) ? fixture.seat : 'p2',
                        subject: false
                    }
                }
            })
            await fixture.reload()
        },
        { mine: ruled, all: of }
    )
    await table.boardAtRest()
}

async function partsOf(table: ScenarioTable): Promise<readonly BoundingBox[]> {
    const arrows = await layerOf(table).locator('[data-read-step]').all()
    return Promise.all([enlarged(table.page), ladderOf(table), ...arrows].map(boxOf))
}

const within = (inner: BoundingBox, outer: BoundingBox) =>
    inner.x >= outer.x - 1 &&
    inner.y >= outer.y - 1 &&
    inner.x + inner.width <= outer.x + outer.width + 1 &&
    inner.y + inner.height <= outer.y + outer.height + 1

async function shownWhole(table: ScenarioTable, parts: readonly BoundingBox[]): Promise<number> {
    // In full screen the view stands in its dialog.
    const view = await boxOf(table.page.locator('[data-board-view] .scaling-surface > *').first())
    const covers = [...parts, await boxOf(table.page.locator(ZoomRow))]
    const drawn = await Promise.all((await whiteRings(table).all()).map(boxOf))
    return drawn.filter((ring) => within(ring, view) && covers.every((over) => !meets(ring, over)))
        .length
}

const sidesOf = (ring: BoundingBox, view: BoundingBox) => edgePast(ring, view)

/** Central, southern, western, northern, isolated, eastern. */
const Shown = {
    desk: [8, 9, 7, 6, 3, 7],
    laptop: [7, 7, 7, 6, 3, 7],
    tablet: [8, 8, 7, 6, 3, 7],
    phone: [5, 4, 6, 4, 2, 6],
    upright: [5, 4, 6, 4, 2, 6],
    sideways: [5, 6, 5, 4, 2, 6],
    narrow: [3, 3, 4, 3, 2, 4]
} as const
const Named = ['central', 'southern', 'western', 'northern', 'isolated', 'eastern'] as const

for (const [size, counts] of [
    ['desk', Shown.desk],
    ['laptop', Shown.laptop],
    ['tablet', Shown.tablet],
    ['phone', Shown.phone],
    ['upright', Shown.upright],
    ['sideways', Shown.sideways],
    ['narrow', Shown.narrow]
] as const) {
    scenario(
        'R-6.2-H1 each kingdom’s charter rings its own spaces and no others, the most of them whole and clear, and the map goes back',
        'pieces-to-read',
        async (table) => {
            const shown: number[] = []
            for (const kingdom of Named) {
                const charter = Kingdoms.find((one) => one.kingdom === kingdom)
                assertExists(charter, 'Every kingdom has its charter')
                await holdWrits(table, charter.id, Beside)
                const stood = await mapPlace(table)
                await expect(rings(table)).toHaveCount(0)
                await readWrit(table, charter.id)
                expect(await ringed(table)).toEqual(charter.spaces.toSorted())
                expect((await mapPlace(table)).scale).toBeCloseTo(stood.scale, 4)
                const parts = await partsOf(table)
                expect(parts).toHaveLength(4)
                const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
                for (const [at, part] of parts.entries()) {
                    expect(within(part, { x: 0, y: 0, width, height })).toBe(true)
                    expect(parts.slice(at + 1).some((other) => meets(part, other))).toBe(false)
                }
                shown.push(await shownWhole(table, parts))
                await putBack(table)
                await expect(rings(table)).toHaveCount(0)
                await expect(ladderOf(table)).toHaveCount(0)
                const back = await mapPlace(table)
                expect(back.scale).toBeCloseTo(stood.scale, 4)
                expect(Math.abs(back.table.x - stood.table.x)).toBeLessThan(1)
                expect(Math.abs(back.table.y - stood.table.y)).toBeLessThan(1)
            }
            expect(shown).toEqual(counts)
        },
        [size]
    )
}

scenario(
    'R-4.4.3 the ladder lights what the seat’s spaces pay: none, two, four, and every one',
    'pieces-to-read',
    async (table) => {
        const charter = Kingdoms.find(({ id }) => id === Central)
        assertExists(charter, 'The centre has its charter')
        const { spaces, vpByLocationsRuled } = charter
        await holdWrits(table, Central, Beside)
        for (const ruled of [0, 2, 4, spaces.length]) {
            await ruleOnly(table, spaces.slice(0, ruled), spaces)
            await readWrit(table, Central)
            const ladder = ladderOf(table)
            await expect(ladder.locator('[data-rung]')).toHaveCount(vpByLocationsRuled.length)
            const lit = await ladder
                .locator('[data-lit]')
                .evaluateAll((all) => all.map((rung) => rung.getAttribute('data-rung')))
            expect(lit).toEqual(ruled === 0 ? [] : [String(Math.min(ruled, 4))])
            await expect(ladder.locator('[data-ruled]')).toHaveText(String(ruled))
            await expect(enlarged(table.page)).toHaveAccessibleDescription(
                new RegExp(`You rule ${ruled} of them`)
            )
            await putBack(table)
        }
    },
    OneEach
)

async function mapFrames(table: ScenarioTable, act: () => Promise<void>) {
    await table.page.evaluate(() => {
        const frames: { x: number; width: number }[] = []
        Object.assign(window, { feudumCharterFrames: frames })
        const root = document.querySelector('[data-game-ui]')
        const sample = () => {
            const { x, width } =
                root?.querySelector('[data-board-surface]')?.getBoundingClientRect() ??
                new DOMRect()
            frames.push({ x, width })
            if (Reflect.get(window, 'feudumCharterFrames') === frames) {
                requestAnimationFrame(sample)
            }
        }
        requestAnimationFrame(sample)
    })
    await act()
    return table.page.evaluate(() => {
        const frames = Reflect.get(window, 'feudumCharterFrames')
        Object.assign(window, { feudumCharterFrames: undefined })
        if (!Array.isArray(frames)) {
            throw new Error('The page kept its frames')
        }
        return frames.map(({ x, width }) => ({ x: Number(x), width: Number(width) }))
    })
}

scenario(
    'the map keeps its scale in every frame as a charter is read, stepped from and put back',
    'pieces-to-read',
    async (table) => {
        await holdWrits(table, Central, Beside)
        const stood = await mapPlace(table)
        const frames = await mapFrames(table, async () => {
            await readWrit(table, Central)
            await table.press(next(table))
            await expect(rings(table)).toHaveCount(0)
            await expect(ladderOf(table)).toHaveCount(0)
            await table.boardAtRest()
            await putBack(table)
        })
        expect(frames.length).toBeGreaterThan(20)
        for (const { width } of frames) {
            expect(Math.abs(width - stood.table.width)).toBeLessThan(0.5)
        }
        expect(Math.max(...frames.map(({ x }) => Math.abs(x - stood.table.x)))).toBeGreaterThan(5)
        expect(Math.abs((frames.at(-1)?.x ?? 0) - stood.table.x)).toBeLessThan(1)
    },
    OneEach
)

scenario(
    'a step on to a charter from another and a mandate is the same piece, its spaces shown as by its own press',
    'pieces-to-read',
    async (table) => {
        await holdWrits(table, Isolated, Beside, Central)
        await readWrit(table, Central)
        const shown = await mapPlace(table)
        await putBack(table)
        await readWrit(table, Isolated)
        await table.press(next(table))
        await expect(rings(table)).toHaveCount(0)
        const piece = await enlarged(table.page).elementHandle()
        await table.press(next(table))
        await expect(rings(table)).toHaveCount(8)
        await expect(ladderOf(table)).toBeVisible()
        await table.boardAtRest()
        expect(await piece?.evaluate((button) => button.isConnected)).toBe(true)
        const now = await mapPlace(table)
        expect(now.scale).toBeCloseTo(shown.scale, 4)
        expect(Math.abs(now.table.x - shown.table.x)).toBeLessThan(1)
        expect(Math.abs(now.table.y - shown.table.y)).toBeLessThan(1)
    },
    OneEach
)

scenario(
    'an edge glows for each ringed space past it, and none does once the charter is put back',
    'pieces-to-read',
    async (table) => {
        await holdWrits(table, Central, Beside)
        await readWrit(table, Central)
        const view = await boxOf(table.page.locator('[data-board-view]'))
        const drawn = await Promise.all((await rings(table).all()).map(boxOf))
        const past = drawn.map((ring) => sidesOf(ring, view)).filter((edge) => edge !== undefined)
        for (const edge of past) {
            await expect(edgeGlow(table, edge).first()).toBeAttached()
        }
        expect(past.length > 0).toBe(table.phone)
        await putBack(table)
        await expect(edgeGlow(table)).toHaveCount(0)
    },
    OneEach
)

scenario(
    'a finger slides a phone’s map under the charter, which stays; put back, the map is where the finger left it',
    'pieces-to-read',
    async (table) => {
        await holdWrits(table, Central, Beside)
        await readWrit(table, Central)
        const charter = await boxOf(enlarged(table.page))
        const slid = await mapPlace(table)
        const step = slid.table.x > slid.view.x - 60 ? -60 : 60
        await table.touchPan(step, 0)
        await expect(rings(table)).toHaveCount(8)
        expect(await boxOf(enlarged(table.page))).toEqual(charter)
        const left = await mapPlace(table)
        expect(Math.abs(left.table.x - slid.table.x - step)).toBeLessThan(10)
        expect(left.scale).toBeCloseTo(slid.scale, 4)
        await table.press(layerOf(table).locator('[data-enlarged]'))
        await expect(layerOf(table)).toHaveCount(0)
        const back = await mapPlace(table)
        expect(Math.abs(back.table.x - left.table.x)).toBeLessThan(1)
        expect(Math.abs(back.table.y - left.table.y)).toBeLessThan(1)
    },
    ['phone', 'sideways', 'narrow']
)

scenario(
    'a finger the browser takes back slides the map under a charter no further',
    'pieces-to-read',
    async (table) => {
        await holdWrits(table, Central, Beside)
        await readWrit(table, Central)
        const { page } = table
        const stood = await mapPlace(table)
        const step = stood.table.x > stood.view.x - 60 ? -60 : 60
        const middle = {
            x: stood.view.x + stood.view.width / 2 - step / 2,
            y: stood.view.y + stood.view.height / 2
        }
        const touch = await page.context().newCDPSession(page)
        const send = (
            type: 'touchStart' | 'touchMove' | 'touchCancel',
            ...touchPoints: (typeof middle)[]
        ) => touch.send('Input.dispatchTouchEvent', { type, touchPoints })
        await send('touchStart', middle)
        await send('touchMove', { ...middle, x: middle.x + step / 2 })
        await send('touchMove', { ...middle, x: middle.x + step })
        await send('touchCancel')
        await touch.detach()
        await table.boardAtRest()
        const left = await mapPlace(table)
        expect(Math.abs(left.table.x - stood.table.x - step)).toBeLessThan(10)
        await page.mouse.move(middle.x, middle.y)
        await page.mouse.move(middle.x - step, middle.y)
        await table.boardAtRest()
        expect((await mapPlace(table)).table).toEqual(left.table)
    },
    ['phone', 'sideways']
)

scenario(
    'a map moved by hand goes back to where the hand left it',
    'pieces-to-read',
    async (table) => {
        await holdWrits(table, Central, Beside)
        await (table.phone ? table.touchPan(-70, 0) : table.dragView(-70, 0))
        const left = await mapPlace(table)
        await readWrit(table, Central)
        await putBack(table)
        const back = await mapPlace(table)
        expect(back.scale).toBeCloseTo(left.scale, 4)
        expect(Math.abs(back.table.x - left.table.x)).toBeLessThan(1)
        expect(Math.abs(back.table.y - left.table.y)).toBeLessThan(1)
    },
    OneEach
)

scenario(
    'Contract, The whole table: a charter read over it rings every space, moves nothing, and leaves it up',
    'pieces-to-read',
    async (table) => {
        await holdWrits(table, Central, Beside)
        await bringWrit(table, Central)
        const stood = await mapPlace(table)
        const zoom = (name: string) =>
            table.page.locator(`[data-board-view] button[aria-label="${name}"]`)
        await table.press(zoom('Zoom out'))
        await table.boardAtRest()
        const whole = await mapPlace(table)
        expect(whole.scale).toBeLessThan(stood.scale)
        await readWrit(table, Central)
        await expect(rings(table)).toHaveCount(8)
        expect(await mapPlace(table)).toEqual(whole)
        await expect(edgeGlow(table)).toHaveCount(0)
        await putBack(table)
        expect(await mapPlace(table)).toEqual(whole)
        await table.press(zoom('Zoom in'))
        await table.boardAtRest()
        const back = await mapPlace(table)
        expect(back.scale).toBeCloseTo(stood.scale, 4)
        expect(Math.abs(back.table.x - stood.table.x)).toBeLessThan(1)
    },
    ['sideways', 'narrow']
)

const litNames = (table: ScenarioTable) =>
    table
        .lit()
        .evaluateAll((all) => all.map((one) => one.getAttribute('data-pick') ?? '').toSorted())

scenario(
    'with a pick open the charter rings its spaces, the map holds still, and the pick is as it was',
    'move-reach-two',
    async (table) => {
        await holdWrits(table, Central, Beside)
        await table.playCard('Move')
        await expect(table.lit().first()).toBeVisible()
        await table.boardAtRest()
        const lit = await litNames(table)
        const stood = await mapPlace(table)
        await readWrit(table, Central)
        await expect(rings(table)).toHaveCount(8)
        const read = await mapPlace(table)
        expect(Math.abs(read.table.x - stood.table.x)).toBeLessThan(1)
        await putBack(table)
        expect(await litNames(table)).toEqual(lit)
        const back = await mapPlace(table)
        expect(back.table.x).toBeCloseTo(stood.table.x, 0)
        expect(back.scale).toBeCloseTo(stood.scale, 4)
    },
    OneEach
)

/** docs/hidden-information.md */
const drawnTable = (table: ScenarioTable): Promise<string> =>
    table.page.locator('.feudum-table').evaluate((root) => {
        const boxes = [...root.querySelectorAll('*')].map((one) => {
            const { x, y, width, height } = one.getBoundingClientRect()
            return [x, y, width, height].map((value) => value.toFixed(1)).join(' ')
        })
        return `${root.outerHTML}\n${boxes.join('\n')}`
    })

scenario(
    'R-4.4.4, R-5.1 reading a charter sends nothing, and another seat’s page and a spectator’s are the same whichever charter it is',
    'pieces-to-read',
    async (table) => {
        for (const viewer of ['p2', 'spectator']) {
            const pages: string[] = []
            for (const charter of [Central, 'writ.charter.western-kingdom'] as const) {
                await openFixture(table.page, 'pieces-to-read')
                await holdWrits(table, charter, Beside)
                const sent = () =>
                    table.page.evaluate(() => window.feudumFixture.host.actions.length)
                const before = await sent()
                await readWrit(table, charter)
                await expect(rings(table).first()).toBeAttached()
                expect(await sent()).toBe(before)
                await table.showSeat(viewer)
                await table.boardAtRest()
                await expect(rings(table)).toHaveCount(0)
                await expect(layerOf(table)).toHaveCount(0)
                await expect(edgeGlow(table)).toHaveCount(0)
                pages.push(await drawnTable(table))
            }
            expect(pages[0] === pages[1], `${viewer} sees one page`).toBe(true)
        }
    },
    ['desk', 'phone']
)

/** Read once each frame callback has run, right before the paint. */
async function watchOthers(table: ScenarioTable, reader: string, stoodAt: number) {
    await table.page.evaluate(
        ({ seat, stood }) => {
            const seen: string[] = []
            Object.assign(window, { feudumOthersSeen: seen })
            const root = document.querySelector('[data-game-ui]')
            const probe = document.body.appendChild(document.createElement('div'))
            probe.style.cssText = 'position: fixed; visibility: hidden; height: 1px; width: 1px'
            new ResizeObserver(() => {
                const { myPlayerId, isViewingHost } = window.feudumSession
                if (myPlayerId !== seat || isViewingHost) {
                    const count = (what: string) => root?.querySelectorAll(what).length ?? 0
                    const at = root?.querySelector('[data-board-surface]')?.getBoundingClientRect()
                    // The next seat's own rest is a hair off, its row of seats being another
                    // height.
                    const off = Math.abs((at?.x ?? 0) - stood) > 5 ? 'slid' : 'still'
                    seen.push(
                        `${count('[data-space-ring]')} ${count('[data-read-ladder]')} ${count('[data-edge-glow]')} ${off}`
                    )
                }
            }).observe(probe)
            const resize = () => {
                probe.style.width = probe.style.width === '1px' ? '2px' : '1px'
                requestAnimationFrame(resize)
            }
            requestAnimationFrame(resize)
        },
        { seat: reader, stood: stoodAt }
    )
    return async () => {
        await expect
            .poll(() =>
                table.page.evaluate((seat) => {
                    const { myPlayerId, isViewingHost } = window.feudumSession
                    return myPlayerId !== seat || isViewingHost
                }, reader)
            )
            .toBe(true)
        await table.boardAtRest()
        const seen = await table.page.evaluate(() => Reflect.get(window, 'feudumOthersSeen'))
        assertExists(seen, 'The next seat’s frames were watched')
        return seen
    }
}

const Onlookers = ['the next seat', 'Host View'] as const

for (const [way, onlooker] of (['is read', 'goes back'] as const).flatMap((way) =>
    Onlookers.map((onlooker) => [way, onlooker] as const)
)) {
    scenario(
        `R-5.1 one screen for all seats: ${onlooker} looks on while a charter ${way}, and none of its frames has a ring, a ladder or the map off its place`,
        'pieces-to-read',
        async (table) => {
            await holdWrits(table, Central, Beside)
            await holdNoTile(table)
            await table.page.evaluate(() => window.feudumFixture.showAll())
            await table.boardAtRest()
            const reader = await table.hand().getAttribute('data-hand-of')
            assertExists(reader, 'A seat plays from its hand')
            const stood = await mapPlace(table)
            // Read by its own press's call, so that the card played meanwhile leaves it on the
            // table.
            await table.page.evaluate((writId: WritId) => {
                window.feudumSession.layers.enlarge({}, () => ({
                    kind: 'writ',
                    faceShown: true,
                    writId
                }))
            }, Central)
            await table.grown(enlarged(table.page))
            await table.page.evaluate(async () => {
                const session = window.feudumSession
                const [card] = session.bottomHand?.cards ?? []
                await session.playFromHand(card.kind)
            })
            await table.boardAtRest()
            await expect(rings(table)).toHaveCount(8)
            // The card's own pick has the map stay: whatever slides it is the charter's.
            const picks = await table.page.evaluate(() => [
                ...window.feudumSession.boardOffer.targets.keys()
            ])
            expect(picks).not.toHaveLength(0)
            expect(picks.filter((target) => !target.startsWith('guild:'))).toEqual([])
            expect(Math.abs((await mapPlace(table)).table.x - stood.table.x)).toBeGreaterThan(5)
            const seen = await watchOthers(table, reader, stood.table.x)
            await table.page.evaluate(
                async ({ does, looks }) => {
                    const session = window.feudumSession
                    // The platform grants Host View and this page hosts no game, so it is staged.
                    const lookOn = async () => {
                        if (looks === 'the next seat') {
                            await session.forfeitTurnCard()
                        } else {
                            const representations = Object(Reflect.get(session, 'representations'))
                            representations.hostGameContext = Reflect.get(session, 'gameContext')
                        }
                    }
                    if (does === 'is read') {
                        await lookOn()
                        return
                    }
                    // Slowed, so the seat changes well before the rings and the map are back.
                    const frame = window.requestAnimationFrame.bind(window)
                    const from = performance.now()
                    window.requestAnimationFrame = (call) =>
                        frame((now) => call(from + (now - from) / 50))
                    session.layers.closeEnlarged()
                    for (let wait = 0; wait < 3; wait += 1) {
                        for (const move of document.getAnimations()) {
                            move.updatePlaybackRate(0.02)
                        }
                        await new Promise((resolve) => frame(resolve))
                    }
                    const root = document.querySelector('[data-game-ui]')
                    if (!root?.querySelector('[data-space-ring]')) {
                        throw new Error('The rings are still on their way')
                    }
                    await lookOn()
                    window.requestAnimationFrame = frame
                },
                { does: way, looks: onlooker }
            )
            expect(new Set(await seen())).toEqual(new Set(['0 0 0 still']))
        },
        ['desk', 'phone']
    )
}

scenario(
    'held sideways in full screen the charter stands on the map, clear of its own parts, and each of its spaces shows or is marked',
    'pieces-to-read',
    async (table) => {
        for (const { id, spaces } of Kingdoms) {
            await holdWrits(table, id, Beside)
            await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
            await expect(table.page.locator('dialog:modal')).toHaveCount(1)
            await table.boardAtRest()
            const stood = await mapPlace(table)
            await readWrit(table, id)
            const parts = await partsOf(table)
            for (const [at, part] of parts.entries()) {
                expect(parts.slice(at + 1).some((other) => meets(part, other))).toBe(false)
            }
            expect(await ringed(table)).toEqual(spaces.toSorted())
            expect(await shownWhole(table, parts)).toBeGreaterThan(spaces.length / 2 - 1)
            await putBack(table)
            const back = await mapPlace(table)
            expect(Math.abs(back.table.x - stood.table.x)).toBeLessThan(1)
        }
    },
    ['sideways']
)

scenario(
    'R-6.2 a charter sealed at the end is read by the seat that held it, its ladder counting for that seat, and is a back in its panel to all others',
    'end-won',
    async (table) => {
        const charter = Kingdoms.find(({ id }) => id === Central)
        assertExists(charter, 'The centre has its charter')
        const ruled = await table.page.evaluate((spaces) => {
            const { state } = window.feudumFixture.host
            return spaces.filter((id) => state.spaces[id].ruler?.playerId === 'p1').length
        }, charter.spaces)
        // A phone's list holds no press of a writ: the seat opened does.
        await table.openSeat('p1')
        await table.press(
            seatLayer(table.page)
                .locator('[data-enlarge$=", sealed"]')
                .filter({ has: table.page.locator(`[data-writ-face="${Central}"]`) })
        )
        await table.grown(enlarged(table.page))
        await expect(ladderOf(table).locator('[data-ruled]')).toHaveText(String(ruled))
        await expect(rings(table)).toHaveCount(charter.spaces.length)
        await putBack(table)
        for (const viewer of ['p3', 'spectator']) {
            await table.showSeat(viewer)
            const theirs = await table.seatPanel('p1')
            await expect(theirs.locator('[data-writ-back="sealed"]')).toHaveCount(1)
            await expect(theirs.locator('[data-writ-face]')).toHaveCount(0)
            await table.closeSeatPanel()
        }
    },
    ['desk', 'phone']
)
