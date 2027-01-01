import type { Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { expect } from './errorWatch.js'
import { boxOf, handStands } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

interface GlideFrame {
    readonly at: number
    readonly cards: Readonly<Record<string, readonly BoundingBox[]>>
    readonly others: readonly number[]
    readonly backs: readonly BoundingBox[]
    readonly chips: number
    readonly scrolls: number
    readonly ends: number
}

declare global {
    interface Window {
        feudumGlide?: GlideFrame[]
    }
}

const Widths: readonly Width[] = ['desk', 'tablet', 'phone', 'sideways']

const GlideMs = 700
const ReturnMs = 200
/** In ms: a frame or two late on a busy machine is no lateness of the glide out. */
const SlackMs = 60

const face = (table: ScenarioTable, kind: string) =>
    table.page.locator(`[data-hand-card="${kind}"] button.face`)
const card = (table: ScenarioTable, kind: string) =>
    table.page.locator(`[data-played-in-hand] [data-played-card="${kind}"]`)

async function pressed(
    table: ScenarioTable,
    press: string,
    kinds: readonly string[],
    {
        ms = 1000,
        then
    }: { ms?: number; then?: { readonly at: number; readonly press: string } } = {}
): Promise<readonly GlideFrame[]> {
    return table.page.evaluate(
        async ({ press, kinds, ms, then }) => {
            const seen = (element: Element) => element.checkVisibility({ visibilityProperty: true })
            const boxOf = (element: Element) => {
                const { x, y, width, height } = element.getBoundingClientRect()
                return { x, y, width, height }
            }
            const found = (selector: string) =>
                [...document.querySelectorAll(selector)].filter(seen)
            const click = (selector: string) => {
                const target =
                    selector === 'undo'
                        ? [...document.querySelectorAll('button')].find(
                              ({ textContent }) => textContent?.trim() === 'Undo'
                          )
                        : document.querySelector(selector)
                if (!target) {
                    throw new Error(`${selector} is on the page`)
                }
                target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
            }
            const frames: GlideFrame[] = []
            const started = performance.now()
            click(press)
            let next = then
            for (;;) {
                await new Promise(requestAnimationFrame)
                const at = performance.now() - started
                if (at > ms) {
                    return frames
                }
                frames.push({
                    at,
                    cards: Object.fromEntries(
                        kinds.map((kind) => [
                            kind,
                            found(
                                `[data-hand-card="${kind}"] button.face, [data-played-card="${kind}"]`
                            ).map(boxOf)
                        ])
                    ),
                    others: found('[data-hand-card]')
                        .filter((one) => !kinds.includes(one.getAttribute('data-hand-card') ?? ''))
                        .map((one) => one.getBoundingClientRect().y),
                    backs: found('[data-writs-fold]').map(boxOf),
                    chips: found('[data-played-in-hand] button.chip').length,
                    scrolls: [
                        ...document.querySelectorAll('html, body, .game-column, [data-game-stack]')
                    ].reduce(
                        (most, one) =>
                            Math.max(
                                most,
                                /auto|scroll|visible/.test(getComputedStyle(one).overflowY)
                                    ? one.scrollHeight - one.clientHeight
                                    : one.scrollTop
                            ),
                        0
                    ),
                    ends: document
                        .getAnimations()
                        .flatMap(({ startTime, effect }) =>
                            startTime !== null &&
                            effect instanceof KeyframeEffect &&
                            effect.target?.closest('[data-bottom-hand], [data-played-in-hand]')
                                ? [
                                      Number(startTime) +
                                          Number(effect.getComputedTiming().endTime) -
                                          started
                                  ]
                                : []
                        )
                        .reduce((last, end) => Math.max(last, end), 0)
                })
                if (next && at >= next.at) {
                    click(next.press)
                    next = undefined
                }
            }
        },
        { press, kinds, ms, ...(then ? { then } : {}) }
    )
}

const middle = ({ x, y, width, height }: BoundingBox) => ({ x: x + width / 2, y: y + height / 2 })
const apart = (a: BoundingBox, b: BoundingBox) =>
    Math.hypot(middle(a).x - middle(b).x, middle(a).y - middle(b).y)

function expectOneBack(
    frames: readonly GlideFrame[],
    [from]: readonly BoundingBox[],
    [to]: readonly BoundingBox[]
) {
    const strays = frames.filter(({ backs }) =>
        from && to
            ? backs.length !== 1 ||
              apart(backs[0], from) + apart(backs[0], to) > apart(from, to) + 1
            : backs.length > 0
    )
    expect(strays).toEqual([])
    const last = frames.at(-1)?.backs[0]
    expect(last && to ? apart(last, to) : 0).toBeLessThan(1)
}

function wayOf(frames: readonly GlideFrame[], kind: string): readonly BoundingBox[] {
    expect(frames.filter(({ cards }) => cards[kind]?.length !== 1)).toEqual([])
    return frames.flatMap(({ cards }) => cards[kind] ?? [])
}

function arrivesAt(frames: readonly GlideFrame[], kind: string): number {
    const way = wayOf(frames, kind)
    const end = way.at(-1)
    const away = way.findLastIndex(
        (box) => end && (apart(box, end) > 1 || Math.abs(box.width - end.width) > 1)
    )
    return frames[away + 1]?.at ?? 0
}

function expectGlides(
    frames: readonly GlideFrame[],
    kind: string,
    from: BoundingBox,
    to: BoundingBox
) {
    const way = wayOf(frames, kind)
    const [first, last] = [way.at(0), way.at(-1)]
    if (!first || !last) {
        throw new Error(`The ${kind} is seen`)
    }
    expect(apart(first, from)).toBeLessThan(apart(from, to) / 4 + 2)
    expect(apart(last, to)).toBeLessThan(1)
    expect(last.width).toBeCloseTo(to.width, 0)
    const left = way.map((box) => apart(box, to))
    const back = left.flatMap((now, at) => (at > 0 && now > (left[at - 1] ?? 0) + 1 ? [at] : []))
    expect(back).toEqual([])
    expect(new Set(left.map(Math.round)).size).toBeGreaterThan(4)
}

const sentOf = (table: ScenarioTable) =>
    table.page.evaluate(() => {
        const { host, seat } = window.feudumFixture
        return (host.sent.get(seat) ?? []).map(({ type }) => type)
    })

scenario(
    'Contract, Playing a card: the picked card glides to its played place and takes its size, one card all the way, as the rest of the hand drops away',
    'undo-two-cards',
    async (table) => {
        if (table.phone) {
            await table.bringToFocus('move')
        }
        await table.boardAtRest()
        const from = await boxOf(face(table, 'move'))
        const scrolls = await table.page.evaluate(
            () => document.documentElement.scrollHeight - document.documentElement.clientHeight
        )
        const frames = await pressed(table, '[data-hand-card="move"] button.face', ['move'])
        await table.settled()
        const to = await boxOf(card(table, 'move'))
        expectGlides(frames, 'move', from, to)
        expect(arrivesAt(frames, 'move')).toBeGreaterThan(GlideMs * 0.6)
        expect(arrivesAt(frames, 'move')).toBeLessThan(GlideMs + SlackMs)
        const midway = frames.filter(({ at }) => at > 50 && at < GlideMs * 0.9)
        expect(midway.every(({ chips }) => chips === 0)).toBe(true)
        const heads = midway.map(({ others }) => Math.min(...others, Infinity))
        expect(heads.filter((head) => head < Infinity).length).toBeGreaterThan(4)
        expect((heads.at(-1) ?? 0) - (heads[0] ?? 0)).toBeGreaterThan(60)
        expect(frames.at(-1)).toMatchObject({ others: [] })
        await expect(table.forfeit()).toBeVisible()
        expect(Math.max(...frames.map((frame) => frame.scrolls))).toBeLessThanOrEqual(
            Math.max(scrolls, 0)
        )
        expect(await sentOf(table)).toEqual([])
    },
    Widths
)

scenario(
    'R-3.3 Contract, Playing a card: with two cards the press on the second sends both gliding, side by side, the first at the left',
    'undo-two-cards',
    async (table) => {
        await table.press(table.twoCards())
        await table.playCard('Tax')
        if (table.phone) {
            await table.bringToFocus('guild')
        }
        const [tax, guild] = [await boxOf(face(table, 'tax')), await boxOf(face(table, 'guild'))]
        const frames = await pressed(table, '[data-hand-card="guild"] button.face', [
            'tax',
            'guild'
        ])
        await table.settled()
        const ends = {
            tax: await boxOf(card(table, 'tax')),
            guild: await boxOf(card(table, 'guild'))
        }
        expectGlides(frames, 'tax', tax, ends.tax)
        expectGlides(frames, 'guild', guild, ends.guild)
        expect(ends.tax.x + ends.tax.width).toBeLessThan(ends.guild.x)
        expect(await sentOf(table)).toEqual([])
    },
    ['desk', 'phone']
)

scenario(
    'Contract, Playing a card: a target pressed 100 ms into the glide is staged, and the card glides on',
    'conquer-asks',
    async (table) => {
        if (table.phone) {
            await table.bringToFocus('conquer')
        }
        const frames = await pressed(table, '[data-hand-card="conquer"] button.face', ['conquer'], {
            then: { at: 100, press: '[data-pick="pawn:p1:1"] [role="button"]' }
        })
        await expect(table.pick('pawn:p1:1')).toHaveAttribute('data-pick-role', 'picked')
        expect(arrivesAt(frames, 'conquer')).toBeGreaterThan(GlideMs * 0.6)
        expect(arrivesAt(frames, 'conquer')).toBeLessThan(GlideMs + SlackMs)
        expect(await sentOf(table)).toEqual([])
    },
    ['desk', 'phone']
)

interface GlideReach {
    readonly targets: readonly { readonly name: string; readonly over: string | undefined }[]
    readonly card: BoundingBox
    readonly view: BoundingBox
    readonly cardOverView?: 'lets through' | 'takes' | undefined
}

/** In px. */
const overFoot = (box: BoundingBox, view: BoundingBox) => view.y + view.height - box.y

async function reachInGlide(table: ScenarioTable, kind: string, ms: number): Promise<GlideReach> {
    return table.page.evaluate(
        async ({ kind, ms, zoomRow }) => {
            const found = (selector: string) => {
                const one = document.querySelector(selector)
                if (!one) {
                    throw new Error(`${selector} is on the page`)
                }
                return one
            }
            const middleOf = (one: Element) => {
                const { x, y, width, height } = one.getBoundingClientRect()
                return { x: x + width / 2, y: y + height / 2 }
            }
            const overIt = (one: Element) => {
                const { x, y } = middleOf(one)
                const top = document.elementFromPoint(x, y)
                return one.contains(top) ? undefined : (top?.outerHTML.slice(0, 120) ?? 'nothing')
            }
            found(`[data-hand-card="${kind}"] button.face`).dispatchEvent(
                new MouseEvent('click', { bubbles: true })
            )
            const started = performance.now()
            while (performance.now() - started < ms) {
                await new Promise(requestAnimationFrame)
            }
            const view = found('[data-board-view]').getBoundingClientRect()
            const lit = [
                ...document.querySelectorAll(
                    '[data-board-surface] [data-pick-role="lit"] [role="button"]'
                )
            ]
                .filter((one) => {
                    const { x, y } = middleOf(one)
                    const inView =
                        x > view.left && x < view.right && y > view.top && y < view.bottom
                    // Held sideways the map is still sliding what it lights from under the zoom
                    // row.
                    const under = document.elementFromPoint(x, y)?.closest(zoomRow)
                    const sideways = document.querySelector('[data-phone="sideways"]')
                    return inView && !(sideways && under)
                })
                .sort((a, b) => middleOf(b).y - middleOf(a).y)
            const undo = [...document.querySelectorAll('button')].filter(
                ({ textContent }) => textContent?.trim() === 'Undo'
            )
            const card = found(`[data-played-card="${kind}"]`)
            const box = card.getBoundingClientRect()
            const at = document.elementFromPoint(
                box.x + box.width / 2,
                (Math.max(box.top, view.top) + view.bottom) / 2
            )
            const boxed = ({ x, y, width, height }: DOMRect) => ({ x, y, width, height })
            return {
                card: boxed(box),
                view: boxed(view),
                targets: [
                    ...lit.map((one) => ({
                        name: one.closest('[data-pick]')?.getAttribute('data-pick') ?? '',
                        over: overIt(one)
                    })),
                    ...undo.map((one) => ({ name: 'Undo', over: overIt(one) }))
                ],
                ...(box.top < view.bottom
                    ? {
                          cardOverView: card.closest('[data-played-key]')?.contains(at)
                              ? 'takes'
                              : 'lets through'
                      }
                    : {})
            } as const
        },
        { kind, ms, zoomRow: ZoomRow }
    )
}

scenario(
    'Contract, Playing a card: 100 ms into the glide nothing stands over a lit space or Undo, and the card on its way lets presses through to the board',
    'cards-migrate-islands',
    async (table) => {
        if (table.phone) {
            await table.bringToFocus('migrate')
        }
        await table.boardAtRest()
        const glide = await reachInGlide(table, 'migrate', 100)
        const { targets, cardOverView } = glide
        expect(targets.length).toBeGreaterThan(1)
        expect(targets.at(-1)?.name).toBe('Undo')
        expect(targets.filter(({ over }) => over !== undefined)).toEqual([])
        const covers = overFoot(glide.card, glide.view) > 0
        expect(cardOverView).toBe(covers ? 'lets through' : undefined)
        await table.settled()
        await table.press(card(table, 'migrate'))
        await expect(table.page.getByRole('dialog')).toBeVisible()
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'Contract, Playing a card: in full screen, where the hand stands over the board, the card on its way lets presses through',
    'cards-migrate-islands',
    async (table) => {
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        if (table.phone) {
            await table.bringToFocus('migrate')
        }
        await table.boardAtRest()
        const { card, view, cardOverView } = await reachInGlide(table, 'migrate', 100)
        expect(overFoot(card, view)).toBeGreaterThan(0)
        expect(cardOverView).toBe('lets through')
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'R-X.2 Contract, Playing a card: Undo brings the card back to its place in the hand as the hand rises, within 200 ms',
    'undo-two-cards',
    async (table) => {
        if (table.phone) {
            await table.bringToFocus('move')
        }
        await table.boardAtRest()
        const home = await boxOf(face(table, 'move'))
        await table.playCard('Move')
        // A desk's pointer lifts the card it stands on.
        await table.page.mouse.move(2, 2)
        const from = await boxOf(card(table, 'move'))
        const frames = await pressed(table, 'undo', ['move'], { ms: 600 })
        await table.boardAtRest(face(table, 'move'))
        const back = await boxOf(face(table, 'move'))
        expect(apart(back, home)).toBeLessThan(1)
        expectGlides(frames, 'move', from, back)
        const ends = frames.map((frame) => frame.ends)
        expect(Math.max(...ends)).toBeGreaterThan(0)
        expect(Math.max(...ends)).toBeLessThanOrEqual(ReturnMs)
        const rising = frames.map(({ others }) => Math.min(...others))
        expect(rising[0]).toBeGreaterThan((rising.at(-1) ?? 0) + 20)
        expect(Math.max(...frames.map((frame) => frame.scrolls))).toBeLessThanOrEqual(0)
    },
    Widths
)

scenario(
    'R-X.2 Contract, Playing a card: on a carousel Undo brings the card back in the middle, as it was played',
    'cards-tax-knight',
    async (table) => {
        const middle = table.page.locator('[data-hand-card][data-focus]')
        await expect(middle).not.toHaveAttribute('data-hand-card', 'tax')
        for (const reducedMotion of ['no-preference', 'reduce'] as const) {
            await table.page.emulateMedia({ reducedMotion })
            await table.playCard('Tax')
            await expect(card(table, 'tax')).toHaveCount(1)
            await table.press(table.undo())
            await expect(middle).toHaveAttribute('data-hand-card', 'tax')
        }
    },
    ['phone', 'sideways']
)

scenario(
    'R-3.3 R-X.2 Contract, Playing a card: Undo takes two cards back one at a time, each to its place',
    'undo-two-cards',
    async (table) => {
        await table.press(table.twoCards())
        await table.playCard('Tax')
        await table.playCard('Guild')
        await table.press(table.undo())
        await expect(card(table, 'guild')).toHaveCount(0)
        await expect(table.raised()).toHaveAttribute('data-hand-card', 'tax')
        await table.press(table.undo())
        await expect(table.raised()).toHaveCount(0)
        await expect(table.inHand()).toHaveCount(4)
        expect(await sentOf(table)).toEqual([])
    },
    ['desk', 'phone']
)

scenario(
    'R-X.2 Contract, Playing a card: an Undo during the glide and a press during the return are each taken, and the card ends where it belongs',
    'undo-two-cards',
    async (table) => {
        const { page } = table
        await page.mouse.move(2, 2)
        if (table.phone) {
            await table.bringToFocus('move')
        }
        await table.boardAtRest()
        const home = await boxOf(face(table, 'move'))
        const play = '[data-hand-card="move"] button.face'
        wayOf(
            await pressed(table, play, ['move'], { ms: 900, then: { at: 200, press: 'undo' } }),
            'move'
        )
        await table.boardAtRest(face(table, 'move'))
        expect(apart(await boxOf(face(table, 'move')), home)).toBeLessThan(1)
        await expect(table.inHand()).toHaveCount(4)

        await table.playCard('Move')
        await page.mouse.move(2, 2)
        const stands = await boxOf(card(table, 'move'))
        wayOf(
            await pressed(table, 'undo', ['move'], { ms: 1200, then: { at: 60, press: play } }),
            'move'
        )
        await handStands(page)
        expect(apart(await boxOf(card(table, 'move')), stands)).toBeLessThan(1)
        await expect(table.hand()).toHaveCount(0)
        expect(await sentOf(table)).toEqual([])
    },
    ['desk', 'phone']
)

scenario(
    'S24 R-3.14.1 Contract, Playing a card: where the press itself sends, the same glide is that Action’s motion, and the turn waits for it',
    'cards-defend',
    async (table) => {
        if (table.phone) {
            await table.bringToFocus('defend')
        }
        const from = await boxOf(face(table, 'defend'))
        const frames = await pressed(table, '[data-hand-card="defend"] button.face', ['defend'], {
            ms: 800
        })
        const end = wayOf(frames, 'defend').at(-1)
        if (!end) {
            throw new Error('The Defend is seen')
        }
        expectGlides(frames, 'defend', from, end)
        expect(arrivesAt(frames, 'defend')).toBeGreaterThan(GlideMs * 0.6)
        await table.settled()
        expect(await sentOf(table)).toEqual(['PlayDefend'])
        await expect(table.page.locator('[data-played-in-hand]')).toHaveCount(0)
    },
    ['desk', 'phone']
)

scenario(
    'R-3.15 Contract, Playing a card: Repeat, and then a card of the round with it, glides to its place and back on Undo, each one card all the way, the folded writs beside them one back',
    'cards-repeat',
    async (table) => {
        const repeatFace = '[data-hand-card="repeat"] button.face'
        const inHand = await boxOf(table.page.locator(repeatFace))
        const played = await pressed(table, repeatFace, ['repeat'])
        await table.settled()
        const beside = await boxOf(card(table, 'repeat'))
        expectGlides(played, 'repeat', inHand, beside)

        if (await table.page.locator('[data-bottom-hand="carousel"]').isVisible()) {
            await table.press(face(table, 'explore'))
            await handStands(table.page)
        }
        const inRound = await boxOf(face(table, 'explore'))
        const back = table.page.locator('[data-writs-fold]')
        const backAt = (await back.count()) > 0 ? [await boxOf(back)] : []
        const kinds = ['repeat', 'explore']
        const picked = await pressed(table, '[data-hand-card="explore"] button.face', kinds)
        await table.settled()
        expectGlides(picked, 'repeat', beside, await boxOf(card(table, 'repeat')))
        expectGlides(picked, 'explore', inRound, await boxOf(card(table, 'explore')))
        const backThen = (await back.count()) > 0 ? [await boxOf(back)] : []
        expectOneBack(picked, backAt, backThen)

        const undone = await pressed(table, 'undo', kinds, { ms: 500 })
        await table.settled()
        expect(apart(wayOf(undone, 'repeat').at(-1) ?? inHand, beside)).toBeLessThan(1)
        expect(apart(wayOf(undone, 'explore').at(-1) ?? inHand, inRound)).toBeLessThan(1)
        expectOneBack(undone, backThen, backAt)
        expect(await sentOf(table)).toEqual([])
    },
    ['desk', 'tablet', 'phone', 'sideways', 'narrow']
)

scenario(
    'Contract, Playing a card: with reduced motion the card stands in its place at once, and is back in the hand at once',
    'undo-two-cards',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        if (table.phone) {
            await table.bringToFocus('move')
        }
        const played = await pressed(table, '[data-hand-card="move"] button.face', ['move'], {
            ms: 400
        })
        const moves = (frames: readonly GlideFrame[]) =>
            new Set(wayOf(frames, 'move').map((box) => Math.round(middle(box).x))).size
        expect(moves(played)).toBe(1)
        expect(played.every(({ others }) => others.length === 0)).toBe(true)
        expect(moves(await pressed(table, 'undo', ['move'], { ms: 400 }))).toBe(1)
    },
    ['desk', 'phone']
)

scenario(
    'R-3.15 Contract, Playing a card: Undo pressed as a card of the round is on its way brings the round’s cards back whole, Repeat one card all the way and the map where it was',
    'cards-repeat',
    async (table) => {
        await table.playCard('Repeat')
        if (await table.page.locator('[data-bottom-hand="carousel"]').isVisible()) {
            await table.bringToFocus('explore')
        }
        await handStands(table.page)
        await table.settled()
        const before = await mapPlace(table)
        const beside = await boxOf(card(table, 'repeat'))
        const inRound = await boxOf(face(table, 'explore'))
        for (const at of [60, 350, 640]) {
            const frames = await pressed(
                table,
                '[data-hand-card="explore"] button.face',
                ['repeat', 'explore'],
                { ms: at + 500, then: { at, press: 'undo' } }
            )
            const copies = frames.filter(
                ({ cards, backs }) =>
                    cards.repeat.length !== 1 || cards.explore.length !== 1 || backs.length > 1
            )
            expect(copies, `${at} ms`).toEqual([])
            await handStands(table.page)
            await table.settled()
            expect(apart(await boxOf(card(table, 'repeat')), beside)).toBeLessThan(1)
            expect(apart(await boxOf(face(table, 'explore')), inRound)).toBeLessThan(1)
            const hidden = table.page.locator('.hand-place [style*="visibility"]')
            await expect(hidden, `${at} ms: nothing left hidden`).toHaveCount(0)
            const now = await mapPlace(table)
            expect(now.scale).toBeCloseTo(before.scale, 4)
            expect(apart(now.view, before.view)).toBeLessThan(1)
            expect(apart(now.table, before.table)).toBeLessThan(1)
        }
        expect(await sentOf(table)).toEqual([])
    },
    ['desk', 'tablet', 'phone', 'sideways', 'narrow']
)

scenario(
    'Contract, Playing a card: a card played that the carousel did not show, with no writ folded beside it, comes to its place as the hand drops away',
    'plate-five',
    async (table) => {
        await expect(table.page.locator('[data-writs-fold]')).toHaveCount(0)
        const dots = table.page.locator('[data-hand-dots] [data-dot]')
        const kinds = await dots.evaluateAll((all) =>
            all.map((dot) => dot.getAttribute('data-dot') ?? '')
        )
        await table.bringToFocus(kinds[0])
        await handStands(table.page)
        const last = kinds[kinds.length - 1]
        await expect(face(table, last)).toHaveCount(0)
        await table.page.evaluate(async (kind) => {
            const card = window.feudumSession.bottomHand?.cards.find((one) => one.kind === kind)
            if (!card) {
                throw new Error('The hand holds the card')
            }
            await window.feudumSession.playFromHand(card.kind)
        }, last)
        await table.settled()
        await expect(card(table, last)).toBeVisible()
        await expect(table.page.locator('[data-bottom-hand]')).toHaveCount(0)
    },
    ['tablet', 'phone']
)

scenario(
    'Contract, Playing a card: a card already played does not glide when the page is loaded again',
    'repeat-deja-vu-dealt',
    async (table) => {
        const places = await table.page.evaluate(async () => {
            await window.feudumFixture.reload()
            const seen = new Set<string>()
            for (let frame = 0; frame < 20; frame += 1) {
                const box = document
                    .querySelector('[data-played-card="repeat"]')
                    ?.getBoundingClientRect()
                seen.add(box ? `${Math.round(box.x)} ${Math.round(box.width)}` : 'gone')
                await new Promise(requestAnimationFrame)
            }
            return [...seen]
        })
        expect(places).toHaveLength(1)
        expect(places).not.toContain('gone')
    },
    ['desk']
)

scenario(
    'R-X.2 Contract, Keyboard and touch: an Undo that takes its button with it leaves the keyboard on the returned card; while there is more to undo it stays on Undo',
    'undo-two-cards',
    async (table) => {
        const { page } = table
        const focusOn = async (target: Locator) => {
            await target.focus()
            await expect(target).toBeFocused()
        }
        for (const reducedMotion of ['no-preference', 'reduce'] as const) {
            await page.emulateMedia({ reducedMotion })
            await table.playCard('Move')
            await focusOn(table.undo())
            await page.keyboard.press('Enter')
            await expect(table.undo()).toHaveCount(0)
            await expect(face(table, 'move')).toBeFocused()
            await page.keyboard.press('Enter')
            await expect(card(table, 'move')).toHaveCount(1)
            await table.settled()
            await table.press(table.undo())
            await expect(table.undo()).toHaveCount(0)
            await table.boardAtRest(face(table, 'move'))
        }
        await table.press(table.twoCards())
        await table.playCard('Tax')
        await table.playCard('Guild')
        await focusOn(table.undo())
        await page.keyboard.press('Enter')
        await expect(card(table, 'guild')).toHaveCount(0)
        await expect(table.undo()).toBeFocused()
        expect(await sentOf(table)).toEqual([])
    },
    ['desk', 'phone', 'sideways']
)
