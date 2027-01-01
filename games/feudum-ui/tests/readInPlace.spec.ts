import type { Locator } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType, cardOf } from '@tabletop/feudum'
import { writName } from '../src/lib/model/writLabels.js'
import { expect } from './errorWatch.js'
import { enlarged, seatLayer, ZoomRow } from './locators.js'
import { expectPressable, expectTargetSize, meets } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'
import {
    bringToMiddle,
    bringWrit,
    foldedWrits,
    lowerWrit,
    raisedWrit,
    raiseWrit,
    writAt,
    writPress,
    writsHeld
} from './writSteps.js'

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

const layerOf = (table: ScenarioTable) => table.page.locator('[data-table-layer="enlarged"]')
const next = (table: ScenarioTable) => layerOf(table).locator('[data-read-step="1"]')
const before = (table: ScenarioTable) => layerOf(table).locator('[data-read-step="-1"]')
const note = (table: ScenarioTable) =>
    layerOf(table).locator('[data-rules-note], [data-read-ladder]')
const sentOf = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumFixture.host.actions.length)
const historyOf = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumSession.gameState.actionCount)

async function boxOf(target: Locator): Promise<BoundingBox> {
    const box = await target.boundingBox()
    assertExists(box, 'It is drawn')
    return box
}

async function readCard(table: ScenarioTable): Promise<string> {
    await table.handAtRest()
    const lens = table.page.locator('[data-hand-card] .magnifier').first()
    const card = lens.locator('xpath=ancestor::*[@data-hand-card]')
    const kind = await card.getAttribute('data-hand-card')
    assertExists(kind, 'A hand card names itself')
    await table.press(lens)
    await table.grown(enlarged(table.page))
    return kind
}

/** R-5.1 Every other seat's writs, and the cards it has not played. */
async function othersOf(table: ScenarioTable, viewer: string) {
    const others = await table.page.evaluate(
        (seat) =>
            window.feudumFixture.host.state.players
                .filter(({ playerId }) => playerId !== seat)
                .map(({ playerId, writs, hand }) => ({ playerId, writs, hand: hand ?? [] })),
        viewer
    )
    expect(others.flatMap(({ hand }) => hand).length).toBeGreaterThan(0)
    const names = await table.page.evaluate(() =>
        window.feudumFixture.host.state.players.map(
            ({ playerId }) => [playerId, window.feudumSession.getPlayerName(playerId)] as const
        )
    )
    const nameOf = new Map(names)
    return others.flatMap(({ playerId, writs, hand }) => [
        ...writs.flatMap((writId) => [writId, writName(writId)]),
        ...hand.map((kind) => `${nameOf.get(playerId)}'s ${cardOf(kind).printedName} card`)
    ])
}

/** docs/hidden-information.md: its ids, texts, titles and names included. */
async function expectNoneOf(table: ScenarioTable, hidden: readonly string[]): Promise<void> {
    const written = await table.page.locator('.feudum-table').evaluate(({ outerHTML }) => outerHTML)
    for (const secret of hidden) {
        expect(written).not.toContain(secret)
    }
}

async function putBack(table: ScenarioTable): Promise<void> {
    await table.page.keyboard.press('Escape')
    await expect(enlarged(table.page)).toHaveCount(0)
}

scenario(
    'R-3.1, R-4.4.4, R-5.1 of another seat only what it has played is read: no hand card and no writ, and a back tells nothing',
    'pieces-to-read',
    async (table) => {
        const hidden = await othersOf(table, 'p1')
        expect(hidden.filter((it) => it.startsWith('writ.')).length).toBeGreaterThan(0)
        const told = () => layerOf(table).evaluate(({ outerHTML }) => outerHTML)

        await table.openSeat('p2')
        const seat = seatLayer(table.page)
        await expect(seat.locator('[data-enlarge*="rit"], [data-enlarge="card back"]')).toHaveCount(
            0
        )
        await table.press(seat.locator('[data-enlarge="Tax card"]'))
        const names = new Set<string | null>()
        for (let press = 0; press < 5; press += 1) {
            names.add(await layerOf(table).getAttribute('aria-label'))
            await expectNoneOf(table, hidden)
            const html = await told()
            for (const kind of ['Mandate', 'Kingdom']) {
                expect(html).not.toContain(kind)
            }
            await table.press(next(table))
        }
        expect([...names].toSorted()).toEqual([
            "Bram's Defend card",
            "Bram's Repeat card",
            "Bram's Tax card"
        ])
        await putBack(table)
        await expect(seat).toBeVisible()
        await table.closeSeatPanel()

        await table.press(table.page.locator('[data-open-stack="forest"]'))
        await expect(layerOf(table)).toHaveAccessibleName(/^The forest stack: 1 of epoch /)
        await expect(enlarged(table.page)).not.toHaveAccessibleDescription(/./)
        await expect(note(table)).toHaveCount(0)
        await expect(next(table)).toHaveCount(0)
        const landscapes = await table.page.evaluate(() =>
            Object.values(window.feudumFixture.host.state.tileLandscapes).map(String)
        )
        const html = await told()
        for (const landscape of new Set(landscapes)) {
            expect(html).not.toContain(landscape)
        }
        await expectNoneOf(table, hidden)
        await putBack(table)
    },
    OneEach
)

scenario(
    'R-4.4.4 one screen for all seats: a writ read by one seat is gone as the next looks on, at once',
    'pieces-to-read',
    async (table) => {
        await table.page.evaluate(() => window.feudumFixture.showAll())
        await table.boardAtRest()
        const reader = await table.hand().getAttribute('data-hand-of')
        assertExists(reader, 'A seat plays from its hand')
        await table.openSeat(reader)
        await table.press(seatLayer(table.page).locator('[data-writ-face]').first())
        await table.grown(enlarged(table.page))
        await expect(note(table)).toBeVisible()
        await table.page.evaluate((seat) => {
            const seen: string[] = []
            Object.assign(window, { feudumReadersSeen: seen })
            const sample = () => {
                const root = document.querySelector('[data-game-ui]')
                if (window.feudumSession.myPlayerId !== seat) {
                    const layer = root?.querySelector('[data-table-layer="enlarged"]')
                    seen.push(layer ? 'read' : 'clear')
                }
                requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
        }, reader)
        await table.page.evaluate(async () => {
            const session = window.feudumSession
            const [card] = session.bottomHand?.cards ?? []
            await session.playFromHand(card.kind)
            await session.forfeitTurnCard()
        })
        await expect
            .poll(() => table.page.evaluate(() => window.feudumSession.myPlayerId))
            .not.toBe(reader)
        await expect(layerOf(table)).toHaveCount(0)
        const seen = await table.page.evaluate(() => Reflect.get(window, 'feudumReadersSeen'))
        expect(new Set(seen)).toEqual(new Set(['clear']))
    },
    ['desktop', 'phone']
)

/**
 * A probe that changes its size each frame has the layer read once every frame callback has run,
 * right before the paint, so what one paint alone would show is seen too.
 */
async function watchOthers(table: ScenarioTable, reader: string) {
    await table.page.evaluate((seat) => {
        const seen: string[] = []
        Object.assign(window, { feudumReadersSeen: seen })
        const root = document.querySelector('[data-game-ui]')
        const probe = document.body.appendChild(document.createElement('div'))
        probe.style.cssText = 'position: fixed; visibility: hidden; height: 1px; width: 1px'
        new ResizeObserver(() => {
            if (window.feudumSession.myPlayerId !== seat) {
                const layer = root?.querySelector('[data-table-layer="enlarged"]')
                seen.push(layer ? `${layer.ariaLabel ?? ''}${layer.innerHTML}` : '')
            }
        }).observe(probe)
        const resize = () => {
            probe.style.width = probe.style.width === '1px' ? '2px' : '1px'
            requestAnimationFrame(resize)
        }
        requestAnimationFrame(resize)
    }, reader)
    return async () => {
        await expect
            .poll(() => table.page.evaluate(() => window.feudumSession.myPlayerId))
            .not.toBe(reader)
        await expect(layerOf(table)).toHaveCount(0)
        const seen = await table.page.evaluate(() => Reflect.get(window, 'feudumReadersSeen'))
        expect(new Set(seen)).toEqual(new Set(['']))
    }
}

for (const way of ['goes back', 'grows'] as const) {
    scenario(
        `R-5.1 one screen for all seats: the seat changes while a writ ${way}, and no frame of the next seat's holds it, its name or its rules`,
        'pieces-to-read',
        async (table) => {
            await table.page.evaluate(() => window.feudumFixture.showAll())
            await table.boardAtRest()
            const reader = await table.hand().getAttribute('data-hand-of')
            assertExists(reader, 'A seat plays from its hand')
            await table.page.evaluate(async () => {
                const session = window.feudumSession
                const [card] = session.bottomHand?.cards ?? []
                await session.playFromHand(card.kind)
            })
            await table.openSeat(reader)
            const writ = seatLayer(table.page).locator('[data-writ-face]').first()
            await writ.scrollIntoViewIfNeeded()
            if (way === 'goes back') {
                await table.press(writ)
                await table.grown(enlarged(table.page))
            }
            const settled = await watchOthers(table, reader)
            const slowed = await table.page.evaluate(async (does) => {
                const root = document.querySelector('[data-game-ui]')
                const press = root?.querySelector(
                    does === 'grows'
                        ? '[data-table-layer="seat"] [data-writ-face]'
                        : '[data-enlarged]'
                )
                press?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
                const sent = window.feudumSession.forfeitTurnCard()
                // Slowed, so the seat changes well before it is there.
                for (let wait = 0; wait < 10; wait += 1) {
                    const moves = root?.querySelector('[data-enlarged]')?.getAnimations() ?? []
                    for (const move of moves) {
                        move.updatePlaybackRate(0.02)
                    }
                    if (moves.length > 0) {
                        await sent
                        return true
                    }
                    await new Promise((resolve) => requestAnimationFrame(resolve))
                }
                return false
            }, way)
            expect(slowed).toBe(true)
            await settled()
        },
        ['desktop', 'phone']
    )
}

scenario(
    'R-3.2 a card a step takes from the hand is no longer read',
    'pieces-to-read',
    async (table) => {
        const kind = await readCard(table)
        const seat = await table.page.evaluate(() => window.feudumFixture.seat)
        await table.another(seat, { type: ActionType.ForfeitCard, kind })
        await expect(layerOf(table)).toHaveCount(0)
        await expect(table.handCard(kind)).toHaveCount(0)
    },
    ['desktop', 'phone']
)

scenario(
    'R-3.5 a card is read whole on the page beside its rules, with nothing dark over the table, and they are its description',
    'pieces-to-read',
    async (table) => {
        await readCard(table)
        const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
        const parts = [enlarged(table.page), note(table), before(table), next(table)]
        const boxes = await Promise.all(parts.map(boxOf))
        for (const [at, box] of boxes.entries()) {
            expect(box.x).toBeGreaterThanOrEqual(0)
            expect(box.y).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width).toBeLessThanOrEqual(width)
            expect(box.y + box.height).toBeLessThanOrEqual(height)
            for (const other of boxes.slice(at + 1)) {
                const clear =
                    box.x + box.width <= other.x + 0.5 ||
                    other.x + other.width <= box.x + 0.5 ||
                    box.y + box.height <= other.y + 0.5 ||
                    other.y + other.height <= box.y + 0.5
                expect(clear).toBe(true)
            }
        }
        for (const arrow of [before(table), next(table)]) {
            const box = await boxOf(arrow)
            expect([Math.round(box.width), Math.round(box.height)]).toEqual([44, 44])
        }
        const clear = await layerOf(table)
            .locator('[data-backdrop]')
            .evaluate((cover) => {
                const { backgroundColor, backgroundImage, opacity } = getComputedStyle(cover)
                return { backgroundColor, backgroundImage, opacity }
            })
        expect(clear).toEqual({
            backgroundColor: 'rgba(0, 0, 0, 0)',
            backgroundImage: 'none',
            opacity: '1'
        })
        const said = await note(table)
            .locator('p')
            .first()
            .evaluate(({ textContent }) => (textContent ?? '').replace(/\s+/g, ' ').trim())
        expect(said.length).toBeGreaterThan(20)
        await expect(enlarged(table.page)).toBeFocused()
        const description = await enlarged(table.page).evaluate((piece) => {
            const id = piece.getAttribute('aria-describedby') ?? ''
            return (piece.ownerDocument.getElementById(id)?.textContent ?? '').replace(/\s+/g, ' ')
        })
        expect(description).toContain(said)
        await putBack(table)
    },
    EverySize
)

scenario(
    'a card grows out of its own place and goes back to it',
    'pieces-to-read',
    async (table) => {
        await table.handAtRest()
        const slot = await table.page
            .locator('[data-hand-card]:has(.magnifier) .face')
            .first()
            .evaluate((face) => {
                const { x, y, width, height } = face.getBoundingClientRect()
                return { x: x + width / 2, y: y + height / 2 }
            })
        const endOf = (at: 'start' | 'end', act: 'read' | 'put back') =>
            table.page.evaluate(
                async ([end, does]) => {
                    const root = document.querySelector('[data-game-ui]')
                    const piece = () => root?.querySelector('[data-enlarged]')
                    const press = root?.querySelector<HTMLElement>(
                        does === 'read' ? '[data-hand-card] .magnifier' : '[data-enlarged]'
                    )
                    press?.click()
                    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
                    for (let wait = 0; wait < 60; wait += 1) {
                        const drawn = piece()
                        const way = drawn
                            ?.getAnimations()
                            .find(({ effect }) => effect?.getTiming().duration === 400)
                        if (drawn && way) {
                            way.pause()
                            way.currentTime = end === 'start' ? 0 : 399.9
                            const { x, y, width, height } = drawn.getBoundingClientRect()
                            const middle = { x: x + width / 2, y: y + height / 2 }
                            const top = document.elementFromPoint(middle.x, middle.y)
                            way.play()
                            return { ...middle, seen: top?.closest('[data-enlarged]') === drawn }
                        }
                        await frame()
                    }
                    return undefined
                },
                [at, act] as const
            )
        const from = await endOf('start', 'read')
        await expect(enlarged(table.page)).toHaveAccessibleDescription(/./)
        await expect(note(table)).toBeVisible()
        assertExists(from, 'It grows')
        expect(from.seen).toBe(true)
        await expect(enlarged(table.page)).toHaveCSS('z-index', 'auto')
        expect(Math.hypot(from.x - slot.x, from.y - slot.y)).toBeLessThan(3)
        await table.grown(enlarged(table.page))
        const to = await endOf('end', 'put back')
        assertExists(to, 'It goes back')
        expect(Math.hypot(to.x - slot.x, to.y - slot.y)).toBeLessThan(3)
        await expect(layerOf(table)).toHaveCount(0)
    },
    OneEach
)

scenario(
    'R-3.5, R-4.4 the arrows go round the hand and the writs after it, and the carousel comes to the card last read',
    'pieces-to-read',
    async (table) => {
        const first = await readCard(table)
        const focused = () =>
            table.page.locator('[data-hand-card][data-focus]').getAttribute('data-hand-card')
        const middle = table.phone ? await focused() : undefined
        const name = () => layerOf(table).getAttribute('aria-label')
        const dots = layerOf(table).locator('[data-read-dot]')
        const lit = () =>
            dots.evaluateAll((all) =>
                all.findIndex((dot) => dot.getAttribute('data-read-dot') === 'on')
            )
        const start = await name()
        const names = [start]
        const set = await dots.count()
        let at = await lit()
        for (let press = 0; press < 10; press += 1) {
            await table.press(next(table))
            if (set > 0) {
                at = (at + 1) % set
                const charter = await layerOf(table).locator('[data-read-ladder]').count()
                await expect(dots).toHaveCount(charter > 0 ? 0 : set)
                expect(await lit()).toBe(charter > 0 ? -1 : at)
            }
            names.push(await name())
            if (table.phone) {
                expect(await focused()).toBe(middle)
            }
        }
        const round = names.indexOf(start, 1)
        expect(round).toBeGreaterThan(1)
        expect(names.slice(round)).toEqual(names.slice(0, names.length - round))
        while ((await name()) !== start) {
            await table.press(before(table))
        }
        await table.press(next(table))
        if (table.phone) {
            await putBack(table)
            await expect(table.handCard(first)).not.toHaveAttribute('data-focus', '')
        }
    },
    OneEach
)

async function readsWrit(table: ScenarioTable, lens: Locator): Promise<void> {
    await expectPressable(table, lens)
    if (table.phone) {
        await expectTargetSize(table, lens)
    }
    await table.press(lens)
    await expect(enlarged(table.page)).toHaveAttribute('data-enlarged', 'writ')
    await expect(note(table)).toBeVisible()
    await putBack(table)
}

for (const fixture of ['writs-one', 'writs-mat', 'writs-five'] as const) {
    scenario(
        `R-4.4 every writ held is read, at rest, raised and with a card played: ${fixture}`,
        fixture,
        async (table) => {
            const sent = await sentOf(table)
            const held = await writsHeld(table)
            const lensOf = (writId: string) =>
                writAt(table, writId).locator('[data-enlarge]:not([data-seat-panel] *)')
            // A tablet's flat writs are read raised.
            const flatTablet = table.page.viewportSize()?.width === 1024
            const readEach = async (played = false) => {
                for (const writId of held) {
                    assertExists(writId, 'A writ names itself')
                    await bringWrit(table, writId)
                    if (!(played && flatTablet)) {
                        await readsWrit(table, lensOf(writId))
                    }
                    await raiseWrit(table, writId)
                    const lens = raisedWrit(table).locator('[data-enlarge]')
                    expect(meets(await boxOf(lens), await boxOf(table.page.locator(ZoomRow)))).toBe(
                        false
                    )
                    await readsWrit(table, lens)
                    await expect(raisedWrit(table)).toHaveAttribute('data-raised-writ', writId)
                    await lowerWrit(table)
                    await expect(raisedWrit(table)).toHaveCount(0)
                }
            }
            await readEach()
            if (table.phone) {
                await bringToMiddle(table, 'tax')
            }
            await table.playCard('Tax')
            await readEach(true)
            expect(await sentOf(table)).toBe(sent)
        },
        ['desk', 'tablet', 'phone', 'sideways', 'narrow']
    )
}

scenario(
    'R-4.4 on a phone the writs opened over a played card are read along: the arrows go round them, and each keeps its own press',
    'writs-mat',
    async (table) => {
        await table.playCard('Tax')
        await table.press(foldedWrits(table))
        const held = (await writsHeld(table)).flatMap((writId) => writId ?? [])
        expect(held).toHaveLength(3)
        for (const writId of held) {
            await expectPressable(table, writPress(table, writId))
        }
        await table.press(writAt(table, held[0]).locator('[data-enlarge]'))
        const read = () => enlarged(table.page).innerHTML()
        const first = await read()
        const faces = new Set<string>()
        for (const _ of held) {
            faces.add(await read())
            await table.press(next(table))
        }
        expect(faces.size).toBe(held.length)
        expect(await read()).toBe(first)
    },
    ['phone', 'sideways', 'narrow']
)

scenario(
    'R-3.1 while drafting, the carousel keeps its eleven cards where they are until the one read goes back, and picks none',
    'hands-both',
    async (table) => {
        await readCard(table)
        const focus = table.page.locator('[data-hand-card][data-focus]')
        const stood = await focus.getAttribute('data-hand-card')
        const last = async () => {
            const name = await layerOf(table).getAttribute('aria-label')
            return name?.match(/(\S+(?: \S+)?) card$/)?.[1]?.toLowerCase()
        }
        for (let press = 0; press < 4; press += 1) {
            await table.press(next(table))
            await expect(focus).toHaveAttribute('data-hand-card', stood ?? '')
        }
        const read = await last()
        assertExists(read, 'The card read is named')
        await putBack(table)
        await expect(focus).not.toHaveAttribute('data-hand-card', stood ?? '')
        expect(read).toContain((await focus.getAttribute('data-hand-card')) ?? 'none')
        await expect(table.handPicked()).toHaveCount(0)
    },
    ['phone', 'sideways', 'tablet']
)

scenario(
    'R-X.1 the arrow keys step the piece read and not History; Escape puts it back',
    'pieces-to-read',
    async (table) => {
        const stood = await historyOf(table)
        await readCard(table)
        const name = await layerOf(table).getAttribute('aria-label')
        await table.page.keyboard.press('ArrowRight')
        await expect(layerOf(table)).not.toHaveAccessibleName(name ?? '')
        await table.page.keyboard.press('ArrowLeft')
        await expect(layerOf(table)).toHaveAccessibleName(name ?? '')
        await table.page.keyboard.press('ArrowUp')
        await table.page.keyboard.press('ArrowDown')
        await table.settled()
        expect(await historyOf(table)).toBe(stood)
        await putBack(table)
    },
    ['desktop']
)

const expectNoRing = (press: Locator) =>
    expect.poll(() => press.evaluate((it) => it.matches(':focus:not(:focus-visible)'))).toBe(true)

scenario(
    'R-X.1 an arrow key held with another steps neither the piece read nor History under it',
    'pieces-to-read',
    async (table) => {
        const { page } = table
        await page.evaluate(() => window.feudumFixture.hearKeys())
        const steps = () => page.evaluate(() => window.feudumSession.currentAction?.index)
        const present = await steps()
        // The keys are heard: with nothing read, one steps the table back.
        await page.keyboard.press('Alt+ArrowLeft')
        await expect.poll(steps).not.toBe(present)
        await table.settled()
        await page.evaluate(() => window.feudumSession.history.goToEnd())
        await table.settled()
        await readCard(table)
        const shown = () =>
            page.evaluate(() => ({
                read: document
                    .querySelector('[data-table-layer="enlarged"]')
                    ?.getAttribute('aria-label'),
                at: window.feudumSession.currentAction?.index,
                viewing: window.feudumSession.isViewingHistory
            }))
        const now = await shown()
        expect(now).toMatchObject({ read: expect.any(String), viewing: false })
        for (const held of ['Alt', 'Control', 'Meta']) {
            for (const arrow of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
                await page.keyboard.press(`${held}+${arrow}`)
                await table.settled()
                expect(await shown(), `${held}+${arrow}`).toEqual(now)
            }
        }
    },
    ['desk', 'phone']
)

scenario(
    'the focus goes to the piece as it is read, stays with it through its arrows, and comes back to the press it came from',
    'pieces-to-read',
    async (table) => {
        const kind = await readCard(table)
        const piece = enlarged(table.page)
        const lens = table.handCard(kind).locator('.magnifier')
        await expect(piece).toBeFocused()
        await expectNoRing(piece)
        await table.press(next(table))
        await expect(piece).toBeFocused()
        await expectNoRing(piece)
        await table.press(before(table))
        await table.press(piece)
        await expect(layerOf(table)).toHaveCount(0)
        await expect(lens).toBeFocused()
        await expectNoRing(lens)

        await table.page.keyboard.press('Enter')
        await expect(piece).toBeFocused()
        for (const stop of [before(table), next(table), piece, before(table)]) {
            await table.page.keyboard.press('Tab')
            await expect(stop).toBeFocused()
        }
        await table.page.keyboard.press('Shift+Tab')
        await expect(piece).toBeFocused()
        await table.page.keyboard.press('ArrowRight')
        await expect(piece).toBeFocused()
        await table.page.keyboard.press('ArrowLeft')
        await putBack(table)
        await expect(lens).toBeFocused()
    },
    OneEach
)

scenario(
    'in full screen a press on a magnifier the keys left the focus on draws no ring round the piece; a key does',
    'pieces-to-read',
    async (table) => {
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        await table.boardAtRest()
        await table.handAtRest()
        const lens = table.page.locator('[data-hand-card] .magnifier').first()
        await table.page.keyboard.press('Tab')
        await lens.focus()
        await expect(lens).toBeFocused()
        expect(await lens.evaluate((it) => it.matches(':focus-visible'))).toBe(true)
        await table.press(lens)
        const piece = enlarged(table.page)
        await table.grown(piece)
        await expect(piece).toBeFocused()
        await expectNoRing(piece)
        await table.press(piece)
        await expect(layerOf(table)).toHaveCount(0)
        await expect(lens).toBeFocused()
        await expectNoRing(lens)
        await table.page.keyboard.press('Enter')
        await expect(piece).toBeFocused()
        expect(await piece.evaluate((it) => it.matches(':focus-visible'))).toBe(true)
    },
    OneEach
)

scenario(
    'after a step on a phone the focus comes back to the magnifier of the card last read; on a desk, to the press it came from',
    'pieces-to-read',
    async (table) => {
        const kind = await readCard(table)
        await table.press(next(table))
        await table.press(enlarged(table.page))
        await expect(layerOf(table)).toHaveCount(0)
        const focused = table.page.locator('[data-hand-row] .magnifier:focus')
        await expect(focused).toHaveCount(1)
        const holder = focused.locator('xpath=ancestor::*[@data-hand-card or @data-mat-writ]')
        if (table.phone) {
            await expect(holder).toHaveAttribute('data-focus', '')
            await expect(holder).not.toHaveAttribute('data-hand-card', kind)
        } else {
            await expect(holder).toHaveAttribute('data-hand-card', kind)
        }
    },
    ['desk', 'tablet', 'phone', 'sideways']
)

scenario(
    "a seat's tile gives the focus to the piece read, which has nowhere else to go, and takes it back",
    'pieces-to-read',
    async (table) => {
        if (table.phone) {
            await table.openSeat('p1')
        }
        const from = table.phone
            ? seatLayer(table.page)
            : table.page.locator('[data-seat-panel="p1"]')
        const tile = from.locator('[data-enlarge$=" tile"]').first()
        await table.press(tile)
        const piece = enlarged(table.page)
        await expect(piece).toBeFocused()
        await expectNoRing(piece)
        await table.press(piece)
        await expect(layerOf(table)).toHaveCount(0)
        await expect(tile).toBeFocused()
        await expectNoRing(tile)
        await table.page.keyboard.press('Enter')
        await expect(piece).toBeFocused()
        await table.page.keyboard.press('Tab')
        await expect(piece).toBeFocused()
        await putBack(table)
        await expect(tile).toBeFocused()
    },
    OneEach
)

scenario(
    'the up and down arrow keys scroll long rules, and step no History',
    'pieces-to-read',
    async (table) => {
        const stood = await historyOf(table)
        await readCard(table)
        const scrolled = () => note(table).evaluate(({ scrollTop }) => scrollTop)
        const long = await note(table).evaluate(
            ({ scrollHeight, clientHeight }) => scrollHeight - clientHeight
        )
        expect(long).toBeGreaterThan(0)
        await table.page.keyboard.press('ArrowDown')
        await expect.poll(scrolled).toBeGreaterThan(0)
        await table.page.keyboard.press('ArrowUp')
        await expect.poll(scrolled).toBe(0)
        expect(await historyOf(table)).toBe(stood)
        await expect(layerOf(table)).toBeVisible()
    },
    ['sideways']
)

scenario(
    "R-4.4 held sideways a raised writ is read along with the seat's other writs, and stands raised as it was",
    'writs-five',
    async (table) => {
        const held = (await writsHeld(table)).flatMap((writId) => writId ?? [])
        expect(held).toHaveLength(5)
        await raiseWrit(table, held[1])
        await expect(table.page.locator('[data-bottom-hand]')).toHaveCount(0)
        const lens = raisedWrit(table).locator('[data-enlarge]')
        await table.press(lens)
        const read = () => enlarged(table.page).innerHTML()
        const first = await read()
        const faces = new Set<string>()
        for (const _ of held) {
            faces.add(await read())
            await table.press(next(table))
        }
        expect(faces.size).toBe(held.length)
        expect(await read()).toBe(first)
        await table.press(next(table))
        const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
        const box = await boxOf(enlarged(table.page))
        expect(box.x + box.width).toBeLessThanOrEqual(width)
        expect(box.y + box.height).toBeLessThanOrEqual(height)
        await table.press(enlarged(table.page))
        await expect(layerOf(table)).toHaveCount(0)
        await expect(raisedWrit(table)).toHaveAttribute('data-raised-writ', held[1])
        await expect(lens).toBeFocused()
    },
    ['sideways', 'narrow']
)

scenario(
    'R-3.7 a press beside the piece puts it back and picks nothing; the next press picks',
    'move-trail',
    async (table) => {
        await table.playCard('Move')
        await table.boardAtRest()
        const piece = table.lit().first()
        const target = await piece.getAttribute('data-pick')
        assertExists(target, 'A piece may move')
        const sent = await sentOf(table)
        await table.press(table.playedSlot().locator('[data-enlarge]'))
        await table.grown(enlarged(table.page))
        const spot = await piece.evaluate((pick) => {
            const { x, y, width, height } = pick.getBoundingClientRect()
            return { x: x + width / 2, y: y + height / 2 }
        })
        const { page } = table
        await (table.phone
            ? page.touchscreen.tap(spot.x, spot.y)
            : page.mouse.click(spot.x, spot.y))
        await expect(layerOf(table)).toHaveCount(0)
        await expect(table.pick(target)).toHaveAttribute('data-pick-role', 'lit')
        expect(await sentOf(table)).toBe(sent)
        await table.press(table.pick(target).locator('[role="button"]').first())
        await expect(table.pick(target)).not.toHaveAttribute('data-pick-role', 'lit')
    },
    ['desk']
)

scenario(
    "R-3.3 another seat's card in play is read where it stands, dark too, and goes as its turn passes",
    'undo-two-cards',
    async (table) => {
        await table.showSeat('p3')
        await table.another('p1', {
            type: ActionType.ForfeitCard,
            kind: 'tax',
            secondCard: true
        })
        await table.boardAtRest()
        const tax = table.playedSlot().locator('[data-enlarge="Tax card"]')
        const place = await boxOf(tax.locator('[data-played-card]'))
        await table.press(tax)
        const piece = enlarged(table.page)
        await table.grown(piece)
        await expect(layerOf(table)).toHaveAccessibleName("Ana's Tax card")
        await expect(piece).toHaveAccessibleDescription(/shillings/)
        await expect(piece).toBeFocused()
        await expect(next(table)).toHaveCount(0)
        expect((await boxOf(piece)).width).toBeGreaterThan(place.width)
        await expectNoneOf(table, await othersOf(table, 'p3'))
        await putBack(table)
        await expect(tax).toBeFocused()
        expect(await boxOf(tax.locator('[data-played-card]'))).toEqual(place)

        await table.press(tax)
        await table.grown(piece)
        await table.another('p1', { type: ActionType.ForfeitCard, kind: 'move' })
        await expect(table.playedSlot()).toHaveCount(0)
        await expect(layerOf(table)).toHaveCount(0)
    },
    OneEach
)

scenario(
    "R-3.15 another seat's Repeat and the card it replays are read one after the other",
    'repeat-deja-vu-dealt',
    async (table) => {
        await table.showSeat('p3')
        await table.boardAtRest()
        await table.press(table.playedSlot().locator('[data-enlarge="Explore card"]'))
        await table.grown(enlarged(table.page))
        await expect(layerOf(table)).toHaveAccessibleName("Ana's Explore card")
        for (const name of ["Ana's Repeat card", "Ana's Explore card"]) {
            await table.press(next(table))
            await expect(layerOf(table)).toHaveAccessibleName(name)
        }
        await putBack(table)
    },
    OneEach
)

scenario(
    'a press on the piece, on its rules or beside them puts it back; a swipe steps it',
    'pieces-to-read',
    async (table) => {
        const { page } = table
        await readCard(table)
        const name = await layerOf(table).getAttribute('aria-label')
        const { x, y, width, height } = await boxOf(enlarged(page))
        const from = { x: x + width / 2, y: y + height / 2 }
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        await page.mouse.move(from.x - 60, from.y, { steps: 4 })
        await page.mouse.up()
        await expect(layerOf(table)).toBeVisible()
        await expect(layerOf(table)).not.toHaveAccessibleName(name ?? '')
        await table.press(enlarged(page))
        await expect(layerOf(table)).toHaveCount(0)

        await readCard(table)
        await table.press(note(table).getByRole('button', { includeHidden: true }))
        await expect(layerOf(table)).toHaveCount(0)

        await readCard(table)
        const { width: across } = page.viewportSize() ?? { width: 0 }
        await (table.phone ? page.touchscreen.tap(across - 3, 3) : page.mouse.click(across - 3, 3))
        await expect(layerOf(table)).toHaveCount(0)
    },
    OneEach
)

scenario(
    'with reduced motion a piece is read, and put back, at once',
    'pieces-to-read',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        const moving = () =>
            table.page.evaluate(async () => {
                const root = document.querySelector('[data-game-ui]')
                const piece = () => root?.querySelector('[data-enlarged]')
                const act = piece() ?? root?.querySelector('[data-hand-card] .magnifier')
                act?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
                await new Promise((resolve) => requestAnimationFrame(resolve))
                return { read: !!piece(), moves: piece()?.getAnimations().length ?? 0 }
            })
        expect(await moving()).toEqual({ read: true, moves: 0 })
        expect(await moving()).toEqual({ read: false, moves: 0 })
    },
    ['desktop', 'phone']
)

scenario(
    'in full screen a card is read inside it',
    'pieces-to-read',
    async (table) => {
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        await readCard(table)
        await expect(table.page.locator('dialog:modal [data-enlarged="card"]')).toBeVisible()
        await expect(note(table)).toBeVisible()
        await putBack(table)
        await expect(table.page.locator('dialog:modal')).toHaveCount(1)
    },
    OneEach
)
