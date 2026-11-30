import type { Locator, Page } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { expect, test } from './errorWatch.js'
import type { ActionType } from '@tabletop/feudum'
import type { FixturePage } from '../src/lib/testing/fixtureTablePage.js'

declare global {
    interface Window {
        feudumFixture: FixturePage
    }
}

const Widths = {
    desktop: { viewport: { width: 1280, height: 900 } },
    phone: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true },
    /** The contract also runs some scenarios at 812 x 375. */
    sideways: { viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true }
} as const

export type Width = keyof typeof Widths

export class ScenarioTable {
    constructor(
        readonly page: Page,
        readonly phone: boolean
    ) {}

    readonly panel = () => this.page.locator('[data-action-panel]')
    readonly primary = () => this.panel().locator('[data-primary]')
    readonly undo = () => this.page.getByRole('button', { name: 'Undo', exact: true })
    readonly popup = () => this.page.locator('[data-board-popup]')
    readonly lit = () =>
        this.page.locator(
            '[data-board-surface] [data-pick-role="lit"], [data-guild-view] [data-pick-role="lit"]'
        )
    readonly count = () => this.panel().locator('[data-hand-count]')

    readonly turnLine = () => this.panel().locator('[data-turn-line]')
    readonly flowLine = () => this.panel().locator('[data-flow-line]')
    readonly waitingLine = () => this.panel().locator('[data-waiting]')
    readonly notes = () => this.panel().locator('[data-note-line]')
    readonly picked = () => this.panel().locator('[data-cards] [data-row][data-picked]')
    readonly stacksLit = () =>
        this.page.locator('[data-board-surface] [data-pick^="stack:"][data-pick-role="lit"]')

    card(label: string): Locator {
        return this.panel().locator(`[data-cards] [data-row="${label}"]`).locator('button').first()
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
            await this.press(this.card(label))
        }
    }

    async mapDims(): Promise<boolean> {
        return this.page
            .locator('[data-board-surface] g[opacity]:not([data-unused])')
            .evaluateAll((groups) =>
                groups.some((group) => Number(group.getAttribute('opacity')) < 1)
            )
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
        if (this.phone || !prefix.startsWith('rank:')) {
            return drawn()
        }
        const [guild] = prefix.slice('rank:guild.'.length).split('.')
        const side = guildSideOf(`guild:${guild}`)
        const seen = new Set<string>()
        await this.throughGuildSides(guild && side ? [side] : ['west', 'east'], async () => {
            for (const piece of await drawn()) {
                seen.add(piece)
            }
        })
        return [...seen]
    }

    async countInGuildSide(side: 'west' | 'east', selector: string): Promise<number> {
        return this.readInGuildSide(side, (scope) =>
            this.page.locator(`${scope} ${selector}`).count()
        )
    }

    async readInGuildSide<T>(
        side: 'west' | 'east',
        read: (scope: string) => Promise<T>
    ): Promise<T> {
        if (this.phone) {
            return read('[data-board-surface]')
        }
        let found: T | undefined
        await this.throughGuildSides([side], async () => {
            found = await read('[data-guild-view]')
        })
        return found as T
    }

    placeOf(piece: string): Promise<string | null> {
        return this.page.locator(`[data-world="${piece}"]`).getAttribute('transform')
    }

    /** A desk's board draws no score ring; its score shows in the zoom row's line. */
    scoreShown(seat: string): Promise<string | null> {
        return this.phone
            ? this.placeOf(`score:${seat}`)
            : this.page
                  .locator(`[data-score-line] [data-score-of="${seat}"]`)
                  .getAttribute('data-score')
    }

    async scoreMotion(seat: string): Promise<unknown> {
        if (this.phone) {
            return `board: score:${seat}`
        }
        const words = await this.page
            .locator(`[data-score-line] [data-score-of="${seat}"]`)
            .getAttribute('aria-label')
        assertExists(words, 'The score line names its seat')
        const name = words.replace(/:.*/s, '')
        return expect.stringMatching(new RegExp(`^score: ${name}'s score [+-]\\d+ vp$`))
    }

    row(label: string): Locator {
        return this.panel().locator(`[data-row="${label}"]`).locator('button').first()
    }

    /** The goods' counts follow the haversack in its label. */
    rowStarting(label: string): Locator {
        return this.panel().locator(`[data-row^="${label}"]`).locator('button').first()
    }

    pick(target: string): Locator {
        if (!this.phone && guildSideOf(target)) {
            return this.page.locator(`[data-guild-view] [data-pick="${target}"]`)
        }
        return this.page.locator(`[data-board-surface] [data-pick="${target}"]`)
    }

    chip(target: string): Locator {
        return this.page.locator(
            [
                ...[`[data-pick="${target}"]`, `[data-chip-of="${target}"]`].map(
                    (holder) => `[data-board-surface] ${holder} [data-chip]`
                ),
                `[data-guild-view] [data-chip-of="${target}"] [data-chip]`
            ].join(', ')
        )
    }

    async openGuildSide(side: 'west' | 'east'): Promise<void> {
        if ((await this.page.locator(`[data-guild-view="${side}"]`).count()) === 0) {
            await this.press(this.page.locator(`[data-guild-side="${side}"]`))
        }
        await expect(this.page.locator(`[data-guild-view="${side}"]`)).toBeVisible()
    }

    popupRow(label: string): Locator {
        return this.popup().locator(`[data-row="${label}"]`).locator('button').first()
    }

    popupRowStarting(label: string): Locator {
        return this.popup().locator(`[data-row^="${label}"]`).locator('button').first()
    }

    async settled(): Promise<void> {
        await this.page.evaluate(() => window.feudumFixture.settled())
    }

    async press(target: Locator): Promise<void> {
        await (this.phone ? target.tap() : target.click())
        await this.settled()
    }

    /** Contract, Pick framing: on a phone the press waits for the board to frame its target. */
    async pressPick(target: string): Promise<void> {
        const side = guildSideOf(target)
        if (!this.phone && side) {
            await this.openGuildSide(side)
        } else {
            const chip = this.page.locator(`[data-focus-chip="${side}"]`)
            if (side && (await chip.getAttribute('aria-pressed')) !== 'true') {
                await this.press(chip)
            }
            await this.boardAtRest()
        }
        const button = this.pick(target).locator('[role="button"]').first()
        // The board's surface clips and never scrolls, so a press reaches only what the view frames.
        await expect(button).toBeInViewport()
        await this.press(button)
    }

    async boardAtRest(): Promise<void> {
        const surface = this.page.locator('[data-board-surface]')
        let last = ''
        await expect
            .poll(
                async () => {
                    const now = JSON.stringify(await surface.boundingBox())
                    const still = now === last
                    last = now
                    return still
                },
                { intervals: [120] }
            )
            .toBe(true)
    }

    async another(playerId: string, move: Record<string, unknown> & { type: ActionType }) {
        await this.page.evaluate(([id, sent]) => window.feudumFixture.host.send(id, sent), [
            playerId,
            move
        ] as const)
        await this.settled()
    }

    async litChips(): Promise<Record<string, string>> {
        if (this.phone) {
            return this.litChipsShown()
        }
        const dotted: ('west' | 'east')[] = []
        for (const side of ['west', 'east'] as const) {
            if (
                (await this.page.locator(`[data-guild-side="${side}"] [data-lit-dot]`).count()) > 0
            ) {
                dotted.push(side)
            }
        }
        const read: Record<string, string> = {}
        await this.throughGuildSides(dotted, async () => {
            Object.assign(read, await this.litChipsShown())
        })
        return read
    }

    private async throughGuildSides(
        sides: readonly ('west' | 'east')[],
        read: () => Promise<void>
    ): Promise<void> {
        const view = this.page.locator('[data-guild-view]')
        const found = (await view.count()) > 0 ? await view.getAttribute('data-guild-view') : null
        await read()
        for (const side of sides) {
            await this.openGuildSide(side)
            await read()
        }
        const last = sides.at(-1)
        if (last && found === null) {
            await this.press(this.page.locator(`[data-guild-side="${last}"]`))
        } else if (last && found !== last && (found === 'west' || found === 'east')) {
            await this.openGuildSide(found)
        }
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
                            .closest('[data-board-surface], [data-guild-view]')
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

    async seatPanel(playerId: string): Promise<Locator> {
        if (!this.phone) {
            return this.page.locator(`[data-seat-column] [data-seat-panel="${playerId}"]`)
        }
        await this.press(this.page.locator(`[data-seat-chip="${playerId}"]`))
        return this.page.locator(`[data-open-seat="${playerId}"] [data-seat-panel="${playerId}"]`)
    }

    async closeSeatPanel(): Promise<void> {
        if (this.phone) {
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

    /** Contract, Supply */
    async writReference(): Promise<{ readonly html: string; readonly writs: readonly string[] }> {
        await this.press(this.page.getByRole('button', { name: 'Supply', exact: true }))
        await this.press(this.page.getByRole('button', { name: 'Writ reference', exact: true }))
        const layer = this.page.locator('[data-table-layer="writs"]')
        await expect(layer).toBeVisible()
        const reference = layer.locator('[data-writ-reference]')
        const html = await reference.innerHTML()
        const writs = await reference.locator('[data-reference-writ]').evaluateAll((faces) =>
            faces.map((face) => {
                const writ = face.getAttribute('data-reference-writ')
                if (writ === null) {
                    throw new Error('The locator matched a writ id')
                }
                return writ
            })
        )
        await this.page.keyboard.press('Escape')
        await expect(layer).toHaveCount(0)
        return { html, writs }
    }

    async showSeat(playerId: string): Promise<void> {
        await this.page.evaluate((id) => window.feudumFixture.show(id), playerId)
        await this.settled()
    }

    /** A flight's path is proved in its own spec; this proves the scenario's Action set it off. */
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

function guildSideOf(target: string): 'west' | 'east' | undefined {
    const [kind, guild] = target.split(':')
    if (kind !== 'guild') {
        return undefined
    }
    return ['alchemist', 'merchant', 'farmer'].includes(guild) ? 'west' : 'east'
}

/** Contract, Palette and S71 */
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
                await body(new ScenarioTable(page, width !== 'desktop'))
                expect(problems).toEqual([])
                expect(await markupProblems(page)).toEqual([])
            })
        })
    }
}
