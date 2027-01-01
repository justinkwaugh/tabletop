import type { Locator, Page } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { boardAtRest, grown, handStands } from './helpers.js'
import { seatLayer, ZoomRow } from './locators.js'
import { expect, test } from './errorWatch.js'
import type { ActionCardKind, ActionType } from '@tabletop/feudum'
import type { FixturePage } from '../src/lib/testing/fixtureTablePage.js'

declare global {
    interface Window {
        feudumFixture: FixturePage
        fadesSeen?: Record<string, { fading: boolean; animated: boolean }>
    }
}

const Widths = {
    desktop: { viewport: { width: 1280, height: 900 } },
    desk: { viewport: { width: 1440, height: 900 } },
    laptop: { viewport: { width: 1280, height: 800 } },
    tablet: { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true },
    air: { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true },
    /** Too narrow for its height to hold both sides' guild boards. */
    tall: { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true },
    slim: { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true },
    phone: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true },
    upright: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    sideways: { viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true },
    narrow: { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }
} as const

export type Width = keyof typeof Widths

/** In ms: its pan then ends where it does. */
const FingerStillMs = 150

const Boards = ':is([data-board-surface], [data-guild-grown])'

export class ScenarioTable {
    constructor(
        readonly page: Page,
        readonly phone: boolean
    ) {}

    readonly panel = () => this.page.locator('[data-action-panel]')
    readonly primary = () => this.panel().locator('[data-primary]')
    readonly undo = () => this.page.getByRole('button', { name: 'Undo', exact: true })
    readonly popup = () => this.page.locator('[data-board-popup]')
    readonly lit = () => this.page.locator('[data-board-surface] [data-pick-role="lit"]')

    readonly playedSlot = () => this.page.locator('[data-played-slot]')
    readonly flowLine = () => this.panel().locator('[data-flow-line]')
    readonly spokenLine = () => this.page.locator('[data-spoken-line]')
    readonly notes = () => this.panel().locator('[data-note-line]')
    readonly raised = () =>
        this.page.locator('[data-hand-mode="playing"] [data-hand-card][data-picked]')
    /** A carousel's dots stand for all. */
    readonly inHand = () =>
        this.page.locator(
            '[data-hand-mode="playing"][data-bottom-hand="fan"] [data-hand-card], [data-hand-mode="playing"] [data-hand-dots] [data-dot]'
        )
    readonly forfeit = () => this.page.locator('[data-played-forfeit]')
    readonly cardSend = () => this.page.locator('[data-played-send]')
    readonly twoCards = () =>
        this.page.getByRole('button', { name: 'Play two cards this turn', exact: true })
    readonly stacksLit = () =>
        this.page.locator('[data-board-surface] [data-pick^="stack:"][data-pick-role="lit"]')

    readonly hand = () => this.page.locator('[data-bottom-hand]')
    readonly king = () => this.page.locator('[data-king]')
    readonly sulfur = () => this.page.locator('[data-sulfur-token]')
    readonly headerWaiting = () => this.page.locator('[data-header-waiting]')
    /** A carousel draws only the cards near its focus; its dots stand for all of them. */
    readonly handPicked = () =>
        this.page.locator(
            '[data-bottom-hand="fan"] [data-hand-card][data-picked], [data-hand-dots] [data-dot][data-picked]'
        )

    handCard(kind: string): Locator {
        return this.page.locator(`[data-hand-card="${kind}"]`)
    }

    /** A desk presses the card; a phone brings it to the middle, then presses it. */
    async pickHand(...kinds: readonly string[]): Promise<void> {
        for (const kind of kinds) {
            if (this.phone) {
                await this.bringToFocus(kind)
            }
            await this.press(this.handCard(kind).locator('button.face'))
        }
    }

    /** A press on a side card brings it to the middle; a far card, by steps. */
    async bringToFocus(kind: string): Promise<void> {
        const order = await this.page
            .locator('[data-hand-dots] [data-dot]')
            .evaluateAll((dots) => dots.map((dot) => dot.getAttribute('data-dot')))
        const target = order.indexOf(kind)
        for (let step = 0; step < order.length; step += 1) {
            const focused = await this.page
                .locator('[data-hand-card][data-focus]')
                .getAttribute('data-hand-card')
            const at = order.indexOf(focused)
            if (at === target) return
            const next = order[at + Math.sign(target - at)] ?? kind
            await this.pressSideCard(next)
            await expect(this.handCard(next)).toHaveAttribute('data-focus', '')
        }
    }

    /** The carousel's cards slide to their places after a focus change. */
    async handAtRest(): Promise<void> {
        await this.page
            .locator('[data-hand-row]')
            .evaluate((row) =>
                Promise.all(
                    row
                        .getAnimations({ subtree: true })
                        .map(({ finished }) => finished.catch(() => undefined))
                )
            )
    }

    /** A card next to the middle one shows only its outer part: a finger presses that part. */
    async pressSideCard(kind: string): Promise<void> {
        await this.handAtRest()
        const side = await this.handCard(kind).boundingBox()
        const middle = await this.page.locator('[data-hand-card][data-focus]').boundingBox()
        assertExists(side, 'The side card is drawn')
        assertExists(middle, 'The middle card is drawn')
        const left = side.x < middle.x
        const x = left
            ? (side.x + Math.min(side.x + side.width, middle.x)) / 2
            : (Math.max(side.x, middle.x + middle.width) + side.x + side.width) / 2
        await this.page.touchscreen.tap(x, side.y + side.height / 2)
        await this.settled()
    }

    card(label: string): Locator {
        return this.page
            .locator(
                `[data-hand-mode="playing"] [data-hand-card] button.face[aria-label="${label}"]`
            )
            .first()
    }

    async playCard(label: string): Promise<void> {
        await this.startCard(label)
        await this.settled()
    }

    /** R-3.3 */
    async playTwoCards(...cards: readonly [ActionCardKind, ActionCardKind]): Promise<void> {
        await this.page.evaluate(async (both) => {
            const { feudumSession: session } = window
            session.pressTwoCards()
            for (const card of both) {
                await session.playFromHand(card)
            }
        }, cards)
        await this.settled()
    }

    /** Before what it sends has played. */
    async startCard(label: string): Promise<void> {
        if (this.phone) {
            const kind = await this.page
                .locator('[data-hand-mode="playing"] [data-hand-card]')
                .filter({ has: this.page.locator(`button.face[aria-label="${label}"]`) })
                .getAttribute('data-hand-card')
            assertExists(kind, `The card ${label} is in the hand`)
            await this.bringToFocus(kind)
        }
        const card = this.card(label)
        await (this.phone ? card.tap() : card.click())
    }

    /** R-3.15 */
    replayCard(label: string): Locator {
        return this.page
            .locator(
                `[data-hand-mode="replaying"] [data-hand-card] button.face:is([aria-label="${label}"], [aria-label^="${label} · "], [aria-label="${label} card"])`
            )
            .first()
    }

    /** R-3.15 */
    async replay(label: string): Promise<void> {
        if (this.phone) {
            // A carousel draws only the cards near its focus; each card's kind is its name.
            await this.bringToFocus(label.toLowerCase())
        }
        await this.press(this.replayCard(label))
    }

    rowIn(block: string, label: string): Locator {
        return this.panel()
            .locator(`[data-rows="${block}"] [data-row="${label}"]`)
            .locator('button')
            .first()
    }

    primaryNamed(label: string): Locator {
        return this.primary().filter({ hasText: label })
    }

    async pressCards(...labels: readonly string[]): Promise<void> {
        for (const label of labels) {
            await this.playCard(label)
        }
    }

    async mapDims(): Promise<boolean> {
        return (await this.page.locator('[data-board-surface] [data-dim-veil]').count()) > 0
    }

    async litUnderPopup(): Promise<string[]> {
        return this.page.evaluate(() => {
            const popup = document.querySelector('[data-board-popup]')
            if (!popup) {
                return []
            }
            const box = popup.getBoundingClientRect()
            const anchor = popup.getAttribute('data-board-popup')
            return [...document.querySelectorAll('[data-board-surface] [data-pick-role="lit"]')]
                .filter((pick) => pick.getAttribute('data-pick') !== anchor)
                .filter((pick) => {
                    const lit = pick.getBoundingClientRect()
                    return (
                        lit.left < box.right &&
                        box.left < lit.right &&
                        lit.top < box.bottom &&
                        box.top < lit.bottom
                    )
                })
                .map((pick) => pick.getAttribute('data-pick') ?? '')
        })
    }

    async pawnsUnderPopup(): Promise<string[]> {
        return this.page.evaluate(() => {
            const popup = document.querySelector('[data-board-popup]')
            if (!popup) {
                return []
            }
            const box = popup.getBoundingClientRect()
            return [...document.querySelectorAll('[data-board-surface] [data-world^="pawn:"]')]
                .filter((pawn) => {
                    const drawn = pawn.getBoundingClientRect()
                    return (
                        drawn.width > 0 &&
                        drawn.left < box.right &&
                        box.left < drawn.right &&
                        drawn.top < box.bottom &&
                        box.top < drawn.bottom
                    )
                })
                .map((pawn) => pawn.getAttribute('data-world') ?? '')
        })
    }

    async declinesInView(): Promise<boolean[]> {
        return this.page.evaluate(() => {
            const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
            if (!view) {
                throw new Error('the table shows the board view')
            }
            return [...document.querySelectorAll('[data-board-surface] [data-decline]')].map(
                (cross) => {
                    const box = cross.querySelector('[role="button"]')?.getBoundingClientRect()
                    return (
                        box !== undefined &&
                        box.width > 0 &&
                        box.left >= view.left &&
                        box.right <= view.right &&
                        box.top >= view.top &&
                        box.bottom <= view.bottom
                    )
                }
            )
        })
    }

    /** Each part is true when it holds. */
    async phonePopupPlace(): Promise<{
        touchingItsSpace: boolean
        clearOfZoomRow: boolean
        clearOfHandPlace: boolean
    }> {
        return this.page.evaluate((zoomRow) => {
            const popup = document.querySelector('[data-board-popup]')
            const anchor = popup?.getAttribute('data-board-popup')
            const space = document.querySelector(`[data-board-surface] [data-pick="${anchor}"]`)
            if (!popup || !space) {
                throw new Error('a popup is open on a space of the board')
            }
            const box = popup.getBoundingClientRect()
            const clearOf = (selector: string) => {
                const other = document.querySelector(selector)?.getBoundingClientRect()
                return (
                    other !== undefined &&
                    !(
                        other.left < box.right &&
                        box.left < other.right &&
                        other.top < box.bottom &&
                        box.top < other.bottom
                    )
                )
            }
            const at = space.getBoundingClientRect()
            // The popup stands its offset off its space, about 8 px.
            const near = (gap: number) => gap >= -1 && gap <= 12
            const above = near(at.top - box.bottom)
            const below = near(box.top - at.bottom)
            const beside = near(at.left - box.right) || near(box.left - at.right)
            const along = box.left < at.right && at.left < box.right
            const level = box.top < at.bottom && at.top < box.bottom
            return {
                touchingItsSpace: ((above || below) && along) || (beside && level),
                clearOfZoomRow: clearOf(zoomRow),
                clearOfHandPlace: clearOf('.hand-place')
            }
        }, ZoomRow)
    }

    /**
     * `fadesSeen` then says of each whether it was drawn part-faded and whether a CSS or Web
     * animation ran on it.
     */
    async watchFades(selectors: Record<string, string>): Promise<void> {
        await this.page.evaluate((watched) => {
            const seen = Object.fromEntries(
                Object.keys(watched).map((name) => [name, { fading: false, animated: false }])
            )
            Object.assign(window, { fadesSeen: seen })
            const watch = () => {
                let present = false
                for (const [name, selector] of Object.entries(watched)) {
                    const element = document.querySelector(selector)
                    if (element) {
                        present = true
                        const opacity = Number(getComputedStyle(element).opacity)
                        seen[name].fading ||= opacity > 0 && opacity < 1
                        seen[name].animated ||= element.getAnimations().length > 0
                    }
                }
                if (present) {
                    requestAnimationFrame(watch)
                }
            }
            requestAnimationFrame(watch)
        }, selectors)
    }

    async fadesSeen(): Promise<Record<string, { fading: boolean; animated: boolean }>> {
        return this.page.evaluate(() => window.fadesSeen ?? {})
    }

    async piecesNamed(prefix: string): Promise<string[]> {
        const drawn = () =>
            this.page.locator(`[data-world^="${prefix}"]`).evaluateAll((pieces) =>
                pieces.map((piece) => {
                    const world = piece.getAttribute('data-world')
                    if (world === null) {
                        throw new Error('The locator matched a world id')
                    }
                    return world
                })
            )
        return drawn()
    }

    countOnBoard(selector: string): Promise<number> {
        return this.page.locator(`[data-board-surface] ${selector}`).count()
    }

    placeOf(piece: string): Promise<string | null> {
        return this.page.locator(`[data-world="${piece}"]`).getAttribute('transform')
    }

    /** The table draws no score ring; a score shows in the seat panel. */
    scoreShown(seat: string): Promise<string | null> {
        return this.page
            .locator(`[data-seat-panel="${seat}"] [data-seat-score]`)
            .getAttribute('data-seat-score')
    }

    async scoreMotion(seat: string): Promise<unknown> {
        const name = await this.page.locator(`[data-seat-panel="${seat}"] .name`).textContent()
        assertExists(name, 'The seat panel names its seat')
        return expect.stringMatching(new RegExp(`^score: ${name}'s score [+-]\\d+ vp$`))
    }

    row(label: string): Locator {
        return this.panel().locator(`[data-row="${label}"]`).locator('button').first()
    }

    rowStarting(label: string): Locator {
        return this.panel().locator(`[data-row^="${label}"]`).locator('button').first()
    }

    pick(target: string): Locator {
        return this.page.locator(`${Boards} [data-pick="${target}"]`)
    }

    chip(target: string): Locator {
        return this.page.locator(
            [`[data-pick="${target}"]`, `[data-chip-of="${target}"]`]
                .map((holder) => `${Boards} ${holder} [data-chip]`)
                .join(', ')
        )
    }

    async dragView(dx: number, dy: number): Promise<void> {
        const view = this.page.locator('[data-board-view]')
        const box = await view.boundingBox()
        assertExists(box, 'the board has a view')
        const from = { x: box.x + box.width / 2 - dx / 2, y: box.y + box.height / 2 - dy / 2 }
        await this.page.mouse.move(from.x, from.y)
        await this.page.mouse.down()
        await this.page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 })
        await this.page.mouse.move(from.x + dx, from.y + dy, { steps: 4 })
        await this.page.mouse.up()
        await this.boardAtRest()
    }

    /**
     * A moved touch is no tap, so a site under it does not open, as a mouse drag's click would open
     * it. `during` is called with the finger still down after each of its `steps`.
     */
    async touchPan(dx: number, dy: number, during?: () => Promise<void>, steps = 8): Promise<void> {
        const view = this.page.locator('[data-board-view]')
        // From the players list the table is a slide right.
        await view.scrollIntoViewIfNeeded()
        const box = await view.boundingBox()
        assertExists(box, 'the board has a view')
        const from = { x: box.x + box.width / 2 - dx / 2, y: box.y + box.height / 2 - dy / 2 }
        const touch = await this.page.context().newCDPSession(this.page)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
        for (let step = 1; step <= steps; step += 1) {
            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [{ x: from.x + (dx * step) / steps, y: from.y + (dy * step) / steps }]
            })
            await during?.()
        }
        // A finger lifted as it moves throws the table on, each time by another length.
        await this.page.waitForTimeout(FingerStillMs)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await touch.detach()
        await this.boardAtRest()
    }

    /**
     * docs/game-ui-layout.md: a phone's cover fit pans to what is off the view; a desk shows it
     * all.
     */
    async panTo(target: Locator): Promise<void> {
        const view = this.page.locator('[data-board-view]')
        await view.scrollIntoViewIfNeeded()
        const sideways = await this.isHeldSideways()
        for (let pan = 0; pan < 8; pan += 1) {
            const [frame, box] = await Promise.all([view.boundingBox(), target.boundingBox()])
            assertExists(frame, 'the board has a view')
            assertExists(box, 'the target is drawn')
            const inside =
                box.x >= frame.x - 1 &&
                box.y >= frame.y - 1 &&
                box.x + box.width <= frame.x + frame.width + 1 &&
                box.y + box.height <= frame.y + frame.height + 1
            // Held sideways a pan is short, so it can end with the target under the zoom row.
            if (inside && !(sideways && (await this.underZoomRow(target)) > 0)) {
                return
            }
            // The hand goes down inside the view, however short it is, and over the zoom row.
            const reach = (gap: number, room: number) => {
                const most = Math.min(300, room)
                return Math.max(-most, Math.min(most, gap))
            }
            const dx = reach(frame.x + frame.width / 2 - (box.x + box.width / 2), frame.width - 40)
            const dy = reach(
                frame.y + frame.height / 2 - (box.y + box.height / 2),
                frame.height - 96
            )
            await (this.phone ? this.touchPan(dx, dy) : this.dragView(dx, dy))
        }
    }

    async isPastView(target: Locator): Promise<boolean> {
        if (!(await target.evaluate((one) => one.closest('[data-board-surface]') !== null))) {
            return false
        }
        await this.boardAtRest()
        const [view, box] = await Promise.all([
            this.page.locator('[data-board-view]').boundingBox(),
            target.boundingBox()
        ])
        assertExists(view, 'the board has a view')
        assertExists(box, 'the target is drawn')
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
        return x < view.x || x > view.x + view.width || y < view.y || y > view.y + view.height
    }

    /** In px; nought where it is clear. */
    private async underZoomRow(target: Locator): Promise<number> {
        const [row, box] = await Promise.all([
            this.page.locator(ZoomRow).boundingBox(),
            target.boundingBox()
        ])
        assertExists(box, 'the target is drawn')
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
        return row && x <= row.x + row.width && y >= row.y && y <= row.y + row.height
            ? y - row.y + 4
            : 0
    }

    async watchBoard(guild: string): Promise<void> {
        // A pick's frame gives the rest back as it closes: the pan waits for the board to rest.
        await this.boardAtRest()
        await this.panTo(this.page.locator(`[data-board-surface] [data-guild-board="${guild}"]`))
    }

    async readGuild(guild: string): Promise<Locator> {
        const lens = this.page.locator(`[data-guild-lens="${guild}"]`)
        const board = this.page.locator(`[data-board-surface] [data-guild-board="${guild}"]`)
        await this.panTo(board)
        await this.press((await lens.count()) > 0 ? lens : board)
        const read = this.page.locator(`[data-guild-read="${guild}"]`)
        await expect(read).toBeVisible()
        await this.grown(read)
        return read
    }

    grown(read: Locator): Promise<void> {
        return grown(read)
    }

    popupRow(label: string): Locator {
        return this.popup().locator(`[data-row="${label}"]`).locator('button').first()
    }

    popupRowStarting(label: string): Locator {
        return this.popup().locator(`[data-row^="${label}"]`).locator('button').first()
    }

    async settled(): Promise<void> {
        await this.page.evaluate(() => window.feudumFixture.settled())
        await handStands(this.page)
        await expect(this.page.locator('[data-bench]')).toHaveCount(0)
    }

    async press(target: Locator): Promise<void> {
        if (await this.isPastView(target)) {
            await this.panTo(target)
        }
        await (this.phone ? target.tap() : target.click())
        await this.settled()
    }

    /** R-4.7 */
    reeveOffer(): Locator {
        return this.page.locator(`${Boards} [data-pick^="reeve:"]`)
    }

    /** R-4.7 */
    private reeveCross(): Locator {
        return this.reeveOffer().locator('[data-decline] [role="button"]')
    }

    /** R-4.7 */
    async keepTheDisc(): Promise<void> {
        const cross = this.reeveCross()
        await this.boardAtRest(cross)
        await this.press(cross)
    }

    /** R-4.7 It is already there, or no disc is free. */
    async keepTheDiscIfAsked(): Promise<void> {
        // On a phone the board that asks stands before its cross is placed on it.
        const asks = this.reeveCross().or(this.page.locator('[data-reeve-layer]'))
        if ((await asks.count()) > 0) {
            await this.keepTheDisc()
        }
    }

    grownGuild(): Locator {
        return this.page.locator('[data-guild-grown]')
    }

    /** R-3.16.1 */
    async openOnGrown(fn: 'trade' | 'pull' | 'push'): Promise<void> {
        await this.settled()
        // A press waits for the board to stand still. A function open alone grows its two boards at
        // once.
        if ((await this.grownGuild().count()) > 0) {
            await this.grown(this.grownGuild().first())
        }
        const open = this.grownGuild().locator(`[data-guild-open="${fn}"]`)
        if ((await open.count()) > 0) {
            await this.press(open)
            await this.settled()
        }
    }

    tradePiece(id: string): Locator {
        return this.grownGuild().locator(`[data-trade-piece="${id}"][data-trade-role="lit"]`)
    }

    pairPiece(id: string): Locator {
        return this.page.locator(`[data-pair-piece="${id}"][data-pair-role="lit"]`)
    }

    async pressPair(...ids: readonly string[]): Promise<void> {
        for (const id of ids) {
            const piece = this.pairPiece(id)
            await this.boardAtRest(piece)
            await this.press(piece)
        }
    }

    async pressPick(target: string): Promise<void> {
        await this.boardAtRest()
        const button = this.pick(target).locator('[role="button"]').first()
        if (await this.isPastView(button)) {
            await this.panTo(button)
        }
        // docs/game-ui-layout.md: the zoom row stands over the view's foot, so what is under it is
        // brought up by a pan.
        const under = await this.underZoomRow(button)
        if (under > 0) {
            await (this.phone ? this.touchPan(0, -under) : this.dragView(0, -under))
        }
        // The board's surface clips and never scrolls, so a press reaches only what the view
        // frames.
        await expect(button).toBeInViewport()
        await this.press(button)
    }

    /** Nor so near one that the browser takes a finger's press for it. */
    async pressBare(): Promise<void> {
        const spot = await this.page.locator('[data-board-view]').evaluate((view) => {
            const box = view.getBoundingClientRect()
            const around = [-24, -12, 0, 12, 24]
            const isBare = (x: number, y: number) => {
                const hit = view.ownerDocument.elementFromPoint(x, y)
                return (
                    hit !== null &&
                    view.contains(hit) &&
                    !hit.closest(
                        '[data-pick], [data-board-popup], [data-guild-board], [data-motion], button, [role="button"]'
                    )
                )
            }
            for (let y = box.top + 24; y < box.bottom - 24; y += 12) {
                for (let x = box.left + 24; x < box.right - 24; x += 12) {
                    if (around.every((dy) => around.every((dx) => isBare(x + dx, y + dy)))) {
                        return { x, y }
                    }
                }
            }
            return undefined
        })
        assertExists(spot, 'The board shows a bare spot')
        await (this.phone
            ? this.page.touchscreen.tap(spot.x, spot.y)
            : this.page.mouse.click(spot.x, spot.y))
        await this.settled()
    }

    boardAtRest(...parts: readonly Locator[]): Promise<void> {
        return boardAtRest(this.page, ...parts)
    }

    ownCell(key: string): Locator {
        return this.page.locator(
            `[data-own-plate] :is([data-plate-cell="${key}"], [data-plate-holds~="${key}"])`
        )
    }

    async pressOwn(key: string): Promise<void> {
        const cell = this.ownCell(key)
        await this.press(cell)
        if ((await cell.getAttribute('data-plate-holds')) !== null) {
            await this.press(this.page.locator(`[data-plate-choice~="${key}"]`))
        }
    }

    /** R-4.3.3 `barrel` is the sulfur's other place. */
    plateGood(good: string): Locator {
        return this.page.locator(`[data-own-plate] [data-plate-good="${good}"]`)
    }

    async another(playerId: string, move: Record<string, unknown> & { type: ActionType }) {
        await this.page.evaluate(([id, sent]) => window.feudumFixture.host.send(id, sent), [
            playerId,
            move
        ] as const)
        await this.settled()
    }

    litChips(): Promise<Record<string, string>> {
        return this.litChipsShown()
    }

    private async litChipsShown(): Promise<Record<string, string>> {
        return Object.fromEntries(
            await this.lit().evaluateAll((picks) =>
                picks.map((pick) => {
                    const target = pick.getAttribute('data-pick')
                    if (target === null) {
                        throw new Error('A lit pick names its target')
                    }
                    const chip =
                        pick.querySelector('[data-chip]') ??
                        pick
                            .closest('[data-board-surface]')
                            ?.querySelector(`[data-chip-of="${target}"] [data-chip]`)
                    // A chip drawn as art is named by its words, not its pieces.
                    return [
                        target,
                        chip?.getAttribute('aria-label') ?? chip?.textContent?.trim() ?? ''
                    ]
                })
            )
        )
    }

    isHeldSideways(): Promise<boolean> {
        return this.page
            .locator('.feudum-table')
            .evaluate((table) => table.getAttribute('data-phone') === 'sideways')
    }

    /**
     * Held sideways the list has a line a seat, so a seat's pieces are read in the seat opened,
     * until `closeSeatPanel`.
     */
    async seatPanel(playerId: string): Promise<Locator> {
        const sideways = await this.isHeldSideways()
        if (sideways) {
            await this.openSeat(playerId)
        }
        const panel = (
            sideways ? seatLayer(this.page) : this.page.locator('[data-seat-column]')
        ).locator(`[data-seat-panel="${playerId}"]`)
        await expect(panel).toHaveCount(1)
        return panel
    }

    async openSeat(playerId: string): Promise<void> {
        await this.press(this.page.locator(`[data-seat-column] [data-open-seat-of="${playerId}"]`))
    }

    async closeSeatPanel(): Promise<void> {
        if ((await this.page.locator('[data-open-seat]').count()) > 0) {
            await this.page.keyboard.press('Escape')
            await expect(this.page.locator('[data-open-seat]')).toHaveCount(0)
        }
    }

    activeSeats(): Promise<readonly string[]> {
        return this.page.evaluate(() => window.feudumFixture.host.state.activePlayerIds)
    }

    async goodsHeld(playerId: string, good: string): Promise<number> {
        const panel = await this.seatPanel(playerId)
        const held = await panel.locator(`[data-supply-good="${good}"]`).textContent()
        await this.closeSeatPanel()
        return Number(held?.replace(/\D/g, ''))
    }

    async showSeat(playerId: string): Promise<void> {
        await this.page.evaluate((id) => window.feudumFixture.show(id), playerId)
        await this.settled()
    }

    /** A flight's path is proved in its own spec. */
    async flightsOf(press: () => Promise<void>): Promise<string[]> {
        await this.page.evaluate(() => {
            const seen = new Map<string, string>()
            Object.assign(window, { feudumFlightsSeen: seen })
            const sample = () => {
                for (const copy of document.querySelectorAll('[data-flight]')) {
                    const flight = copy.getAttribute('data-flight')
                    if (flight === null) {
                        throw new Error('The selector matched a flight id')
                    }
                    const label = copy.querySelector('[aria-label]')?.getAttribute('aria-label')
                    seen.set(flight, `${copy.getAttribute('data-flight-row')}: ${label ?? ''}`)
                }
                for (const token of document.querySelectorAll('[data-transient]')) {
                    const id = token.getAttribute('data-transient')
                    seen.set(`token-${id}`, `token: ${token.getAttribute('data-token')}`)
                }
                for (const piece of document.querySelectorAll('[data-motion]')) {
                    if (piece.getAttribute('transform') || piece.getAttribute('style')) {
                        const name = piece.getAttribute('data-motion')
                        seen.set(`board-${name}`, `board: ${name}`)
                    }
                }
                if (Reflect.get(window, 'feudumFlightsSeen') === seen) {
                    requestAnimationFrame(sample)
                }
            }
            requestAnimationFrame(sample)
        })
        await press()
        return this.page.evaluate(() => {
            const seen = Reflect.get(window, 'feudumFlightsSeen')
            if (!(seen instanceof Map)) {
                throw new Error('The page kept the flights it watched')
            }
            Object.assign(window, { feudumFlightsSeen: undefined })
            return [...seen.values()].map(String).sort()
        })
    }
}

export function markupProblems(page: Page): Promise<string[]> {
    return page.evaluate(() => window.feudumFixture.markupProblems())
}

export async function openFixture(page: Page, name: string): Promise<void> {
    await page.goto('/')
    await page.addScriptTag({
        type: 'module',
        content: `import { openFixture } from '/src/lib/testing/fixtureTablePage.ts'
            try {
                await openFixture(${JSON.stringify(name)})
                document.body.dataset.fixtureOpen = ''
            } catch (error) {
                document.body.dataset.fixtureError = error.message
            }`
    })
    await page.waitForSelector('body[data-fixture-open], body[data-fixture-error]', {
        timeout: 45_000
    })
    const refused = await page.locator('body').getAttribute('data-fixture-error')
    if (refused !== null) {
        throw new Error(refused)
    }
}

export function scenario(
    title: string,
    fixture: string,
    body: (table: ScenarioTable) => Promise<void>,
    widths: readonly Width[] = ['desktop', 'phone']
): void {
    for (const width of widths) {
        test.describe(width, () => {
            test.use(Widths[width])
            test(title, async ({ page }) => {
                const problems: string[] = []
                page.on('console', (message) => {
                    if (/Error (applying|handling)/.test(message.text())) {
                        problems.push(message.text())
                    }
                })
                await openFixture(page, fixture)
                await body(new ScenarioTable(page, 'hasTouch' in Widths[width]))
                expect(problems).toEqual([])
                expect(await markupProblems(page)).toEqual([])
            })
        })
    }
}
