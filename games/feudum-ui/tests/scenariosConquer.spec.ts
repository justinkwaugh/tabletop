import { expect, type Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { test } from './errorWatch.js'
import { ActionType } from '@tabletop/feudum'
import { shot as shotOf, wholeLog } from './helpers.js'
import { enlarged } from './locators.js'
import { EveryWidth, expectFramedOrMarked, expectPressable, meets, pickFits } from './pressable.js'
import { openFixture, scenario, type ScenarioTable } from './scenarioTable.js'
import { expectReplayLands, replayLast } from './replayWatch.js'

const AnaKnight = 'pawn:p1:1'
const AnaFeudum = 'feudum:space.forest.2'
const AnaBehemoth = 'monster:behemoth'
const BramSerf = 'marker:space.forest.2:p2:serf'
const BramFarmer = 'pawn:p2:1'
const SerfWorld = '[data-world="marker:space.forest.2:serf"]'
const RulerWorld = '[data-world="marker:space.forest.2:ruler"]'
const DiscWorld = '[data-world="disc:space.forest.2"]'
const Sword = 'Use sword for free: +1 attack'
const Bow = 'Use bow for free: +1 attack'
const Starve = 'Starve the People'

const onBoard = (table: ScenarioTable, selector: string) =>
    table.page.locator(`[data-board-surface] ${selector}`)

/** R-3.14.1, R-3.14.2 */
const answerChip = (table: ScenarioTable) =>
    onBoard(table, '[data-answer] [data-answer-chip] [role="button"]')
const answerCross = (table: ScenarioTable) =>
    onBoard(table, '[data-answer] [data-decline] [role="button"]')

/** R-4.8.2 */
const tally = (table: ScenarioTable) => onBoard(table, '[data-fight-tally]')
const total = (table: ScenarioTable, side: 'attack' | 'defence') =>
    tally(table).locator(`[data-tally-total="${side}"]`)

async function expectTotals(table: ScenarioTable, attack: number, defence: number) {
    await expect(total(table, 'attack')).toHaveText(String(attack))
    await expect(total(table, 'defence')).toHaveText(String(defence))
    // R-4.8.2 A tie goes to the defence.
    const ahead = attack > defence ? 'attack' : 'defence'
    await expect(tally(table).locator('[data-wins]')).toHaveAttribute('data-tally-total', ahead)
}

/** R-4.8.2 Crossed while the attack wins, broken while it cannot. */
const sword = (table: ScenarioTable) => onBoard(table, '[data-fight-send] [role="button"]')
const swordLook = (table: ScenarioTable) => onBoard(table, '[data-fight-send]')
const commitRow = (table: ScenarioTable, key: string) =>
    onBoard(table, `[data-commit-row="${key}"]`)
const commitChip = (table: ScenarioTable, label: string) =>
    onBoard(table, `[data-commit-chip="${label}"]`)
const commitPress = (table: ScenarioTable, label: string) =>
    commitChip(table, label).locator('[role="button"]')
const crossOf = (table: ScenarioTable, key: string) =>
    commitRow(table, key).locator('[data-decline] [role="button"]')
/** In ms, less two frames. */
const LeastTallyMs = 1660

interface FightFrame {
    readonly at: number
    readonly sent: boolean
    readonly totals: readonly (string | null)[]
    readonly overTheSpace: readonly (string | null)[]
    /** By its row of the flights. */
    readonly flights: readonly (string | null)[]
}

async function fightFrames(
    table: ScenarioTable,
    press: () => Promise<void>
): Promise<readonly FightFrame[]> {
    const { page } = table
    const frames = await page.evaluateHandle(() => {
        const seen: FightFrame[] = []
        const look = () => {
            const board = document.querySelector('[data-board-surface]')
            const flights = [...document.querySelectorAll('[data-flight-row]')]
                .filter((flight) => getComputedStyle(flight).visibility === 'visible')
                .map((flight) => flight.getAttribute('data-flight-row'))
            seen.push({
                at: performance.now(),
                sent: board?.querySelector('[data-fight-send]') === null,
                totals: [...(board?.querySelectorAll('[data-tally-total]') ?? [])].map(
                    ({ textContent }) => textContent
                ),
                overTheSpace: [...(board?.querySelectorAll('[data-token] text') ?? [])].map(
                    ({ textContent }) => textContent
                ),
                flights
            })
            requestAnimationFrame(look)
        }
        look()
        return seen
    })
    await press()
    await table.settled()
    return frames.jsonValue()
}
const starveSend = (table: ScenarioTable) => onBoard(table, '[data-starve-send] [role="button"]')
const addSaltpeter = (table: ScenarioTable) => commitPress(table, 'Add saltpeter')

const sentTypes = (table: ScenarioTable): Promise<string[]> =>
    table.page.evaluate(() => window.feudumFixture.host.actions.map(({ type }) => type))

async function sentBy(table: ScenarioTable, press: () => Promise<void>): Promise<string[]> {
    const before = (await sentTypes(table)).length
    await press()
    await table.settled()
    return (await sentTypes(table)).slice(before)
}

async function pressOnBoard(table: ScenarioTable, target: Locator): Promise<void> {
    await table.boardAtRest()
    await table.panTo(target)
    await expect(target).toBeInViewport()
    await table.press(target)
}

async function shot(table: ScenarioTable, name: string): Promise<void> {
    const size = table.page.viewportSize()
    await shotOf(table.page, `conquer-${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}

/**
 * Only a pick too wide for an upright phone has its chips framed alone, 2 px inside the view's
 * edge, and there the press of a cross may run on past its circle and the edge.
 */
async function expectPickFramed(table: ScenarioTable): Promise<void> {
    const staged = await stagedFight(table)
    const drawn = (cross: string) => [
        litButtons(table)
            .or(tabs(table))
            .or(tally(table))
            .or(swordLook(table))
            .or(onBoard(table, '[data-starve-send]'))
            .or(onBoard(table, `[data-commit-chip], [data-commit-row] ${cross}`)),
        ...staged
    ]
    const whole = drawn('[data-decline]')
    await table.boardAtRest(...whole)
    const isWhole = (await table.isHeldSideways()) || (await pickFits(table, whole))
    await expectFramedOrMarked(table, isWhole ? whole : drawn('[data-decline] > circle'))
}

async function stagedFight(table: ScenarioTable): Promise<Locator[]> {
    const fight = onBoard(table, '[data-fight-tally]')
    const starve = onBoard(table, '[data-starve-send]')
    const target =
        (await fight.count()) > 0
            ? await fight.getAttribute('data-fight-tally')
            : (await starve.count()) > 0
              ? await starve.getAttribute('data-starve-send')
              : null
    if (target === null) {
        return []
    }
    const drawn = onBoard(table, `[data-pick="${target}"], [data-world="${target}"]`)
    const [kind, place] = target.split(':')
    const space =
        kind === 'feudum' || kind === 'marker'
            ? place
            : await onBoard(table, `[data-world="${target}"]`).getAttribute('data-space')
    expect(space, `the space ${target} stands on`).toBeTruthy()
    return [drawn, onBoard(table, `[data-world][data-space="${space}"]`)]
}

async function expectApart(
    table: ScenarioTable,
    own: Locator,
    others: readonly Locator[] = []
): Promise<void> {
    const boxesOf = async (group: Locator) => {
        const boxes: { name: string; box: BoundingBox }[] = []
        for (const one of await group.all()) {
            const box = await one.boundingBox()
            if (box) {
                boxes.push({ name: (await one.getAttribute('aria-label')) ?? 'box', box })
            }
        }
        return boxes
    }
    // On a phone the pick's frame zooms in after the press, and each box is read in its own round
    // trip, so boxes read during the zoom come from different frames.
    await table.boardAtRest(own, ...others)
    const mine = await boxesOf(own)
    const theirs = (await Promise.all(others.map(boxesOf))).flat()
    const meeting = mine.flatMap((a, index) =>
        [...mine.slice(index + 1), ...theirs]
            .filter((b) => meets(a.box, b.box))
            .map((b) => `${a.name} meets ${b.name}`)
    )
    expect(meeting).toEqual([])
}

const litRings = (table: ScenarioTable) =>
    table.page.locator('[data-board-surface] [data-pick-role="lit"] > rect:first-child')
const tabs = (table: ScenarioTable) => onBoard(table, '[data-chip="tab"]')
const litButtons = (table: ScenarioTable) =>
    table.page.locator('[data-board-surface] [data-pick-role="lit"] [role="button"]')

async function defendCardsSeen(table: ScenarioTable, of: string): Promise<number> {
    const panel = await table.seatPanel(of)
    const seen = await panel.locator('[data-seat-card="defend"]').count()
    await table.closeSeatPanel()
    return seen
}

const scoreOf = async (table: ScenarioTable, of: string): Promise<string | null> => {
    const panel = await table.seatPanel(of)
    const score = await panel.locator('[data-seat-score]').getAttribute('data-seat-score')
    await table.closeSeatPanel()
    return score
}

scenario(
    'S32 R-3.14.1 Conquer that asks: the tab, a press that stages, the tally beside it and the sword that sends',
    'conquer-asks',
    async (table) => {
        await table.playCard('Conquer')
        await expect(table.chip(AnaKnight)).toHaveAttribute(
            'aria-label',
            'Conquer: attack 3 against defence 2'
        )
        await expect(table.chip(AnaKnight)).toHaveAttribute('data-chip', 'tab')
        await expect(table.chip(AnaKnight).locator('[data-crossed-swords]')).toHaveCount(1)
        await expect(table.pick(AnaKnight).locator('rect[stroke-dasharray]')).toHaveCount(0)
        await expectPickFramed(table)
        await expectPressable(table, litButtons(table))
        await shot(table, 'lit')
        expect(await sentBy(table, () => table.pressPick(AnaKnight))).toEqual([])
        await expect(table.pick(AnaKnight)).toHaveAttribute('data-pick-role', 'picked')
        await expectTotals(table, 3, 2)
        await expect(swordLook(table)).toHaveAttribute('data-fight-send', 'crossed')
        await expect(table.forfeit()).toBeVisible()
        await expectPickFramed(table)
        await expectPressable(table, sword(table))
        await expectApart(table, tally(table), [litRings(table)])
        await shot(table, 'staged')

        // R-X.2 Undo before the send takes back the stage, not an Action.
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(tally(table)).toHaveCount(0)
        await expect(table.pick(AnaKnight)).toHaveAttribute('data-pick-role', 'lit')
        await table.pressPick(AnaKnight)
        expect(await sentBy(table, () => pressOnBoard(table, sword(table)))).toEqual([
            ActionType.Conquer
        ])
        expect(await table.activeSeats()).toEqual(['p1'])
        await expect(table.headerWaiting()).toHaveText('Waiting on Ana')
        // R-X.2 The ask reveals nothing: the attacker may take it back until Ana answers.
        await expect(table.undo()).toBeVisible()
        await expect(answerChip(table)).toHaveCount(0)
        await expect(sword(table)).toHaveCount(0)
        await expectTotals(table, 3, 2)

        await table.showSeat('p3')
        await expect(table.headerWaiting()).toHaveText('Waiting on Ana')
        await expect(table.undo()).toHaveCount(0)
        await expect(table.panel().getByRole('button')).toHaveCount(0)
        await expectTotals(table, 3, 2)
        await expect(sword(table)).toHaveCount(0)

        await table.showSeat('p1')
        await expect(answerChip(table)).toBeVisible()
        await expect(table.headerWaiting()).toHaveCount(0)

        // R-X.2
        await table.showSeat('p2')
        await table.press(table.undo())
        await expect(table.card('Conquer')).toBeVisible()
        await expect(table.headerWaiting()).toHaveCount(0)
        await expect(tally(table)).toHaveCount(0)
        expect(await table.activeSeats()).toEqual(['p2'])
        await table.showSeat('p1')
        await expect(answerChip(table)).toHaveCount(0)
        await expect(answerCross(table)).toHaveCount(0)
    },
    EveryWidth
)

/** R-X.2 Her answer ends his Undo. */
async function conquerAsked(table: ScenarioTable) {
    await table.playCard('Conquer')
    await table.pressPick(AnaKnight)
    await pressOnBoard(table, sword(table))
    await expect(table.headerWaiting()).toHaveText('Waiting on Ana')
    await expect(table.undo()).toBeVisible()
    await table.watchFades({ undo: '[data-table-header] button', ana: '[data-waiting-seat="Ana"]' })
    await table.another('p1', {
        type: ActionType.AnswerAttack,
        flipDefend: false,
        revealsInfo: true
    })
    await expect(table.undo()).toHaveCount(0)
    await expect(table.page.locator('[data-waiting-seat="Ana"]')).toHaveCount(0)
}

scenario(
    "S32 R-X.2 Ana's answer ends the attacker's Undo: it fades out, as her chip does",
    'conquer-asks',
    async (table) => {
        await conquerAsked(table)
        expect(await table.fadesSeen()).toEqual({
            undo: { fading: true, animated: false },
            ana: { fading: true, animated: false }
        })
    }
)

test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    scenario(
        'S32 S28 Contract, Animation plan: with reduced motion Undo and the chip go, and a refused pick rings red, with no animation',
        'conquer-asks',
        async (table) => {
            await conquerAsked(table)
            expect(await table.fadesSeen()).toEqual({
                undo: { fading: false, animated: false },
                ana: { fading: false, animated: false }
            })

            await openFixture(table.page, 'move-pinned')
            await table.playCard('Move')
            const pinned = table.pick('pawn:p1:1')
            await table.press(pinned.locator('[data-refuse-press]'))
            const refused = pinned.locator('[data-pick-refused]')
            await expect(refused).toHaveCount(1)
            const piece = table.page.locator('[data-world="pawn:p1:1"] [data-pick-shake]')
            await expect(piece).toHaveCount(1)
            for (const shaken of [refused, piece]) {
                expect(
                    await shaken.evaluate((node) =>
                        [node, ...node.querySelectorAll('*')].some(
                            (part) => part.getAnimations().length > 0
                        )
                    )
                ).toBe(false)
            }
        }
    )
})

scenario(
    "S33 R-4.8-H5 Defender with Defend: an attacker who can't add resolves at once",
    'conquer-asked-defend-nothing-to-add',
    async (table) => {
        const scoreBefore = Number(await scoreOf(table, 'p1'))
        await pressOnBoard(table, answerChip(table))
        expect(await table.activeSeats()).not.toContain('p1')
        await expect(table.panel().locator('[data-combat-tally]')).toHaveCount(0)
        await expect(tally(table)).toHaveCount(0)
        await table.showSeat('p2')
        await expect(tally(table)).toHaveCount(0)
        await expect(addSaltpeter(table)).toHaveCount(0)
        await expect(table.page.locator('[data-world="pawn:p1:1"]')).toHaveCount(1)
        expect(Number(await scoreOf(table, 'p1'))).toBe(scoreBefore + 1)
    }
)

scenario(
    'S35 R-3.14.1 Conquer that does not ask: a lone target still takes two presses; Undo after the send takes it back',
    'conquer-no-ask',
    async (table) => {
        await table.playCard('Conquer')
        await expect(table.chip(AnaKnight)).toHaveAttribute(
            'aria-label',
            'Conquer: attack 3 against defence 2'
        )
        expect(await sentBy(table, () => table.pressPick(AnaKnight))).toEqual([])
        expect(await sentBy(table, () => pressOnBoard(table, sword(table)))).toEqual([
            ActionType.Conquer
        ])
        await expect(addSaltpeter(table)).toBeVisible()
        await expect(table.panel()).not.toContainText('Add to the attack')
        await expect(table.panel()).not.toContainText("can't be undone")
        await expect(table.primary().filter({ hasText: /^Attack/ })).toHaveCount(0)
        await expect(swordLook(table)).toHaveAttribute('data-fight-send', 'crossed')
        await expect(table.undo()).toBeVisible()
        await table.press(table.undo())
        await expect(table.card('Conquer')).toBeVisible()
        await expect(tally(table)).toHaveCount(0)
        await expect(table.panel().locator('[data-combat-tally]')).toHaveCount(0)
    }
)

scenario(
    'S36 R-4.8.2 CommitAttack: the extras as chips by the attacker; the third seat sees none until sent',
    'conquer-commit',
    async (table) => {
        await expectTotals(table, 3, 3)
        await expect(swordLook(table)).toHaveAttribute('data-fight-send', 'broken')
        await table.press(addSaltpeter(table))
        await expectTotals(table, 4, 3)
        await table.press(commitPress(table, Sword))
        await expectTotals(table, 5, 3)
        await expect(commitRow(table, 'writ.mandate.3')).toHaveCount(0)
        await expect(swordLook(table)).toHaveAttribute('data-fight-send', 'crossed')
        await expect(tally(table).locator('[data-tally-entry="weapon"]')).toHaveCount(1)

        await table.showSeat('p3')
        await expectTotals(table, 3, 3)
        await expect(tally(table).locator('[data-tally-entry="saltpeter"]')).toHaveCount(0)
        await expect(sword(table)).toHaveCount(0)
        await expect(commitRow(table, 'saltpeter')).toHaveCount(0)
        await table.showSeat('p2')

        await table.press(table.undo())
        await expectTotals(table, 4, 3)
        await table.press(table.undo())
        await expectTotals(table, 3, 3)

        await table.press(addSaltpeter(table))
        await table.press(commitPress(table, Sword))
        const scoreBefore = Number(await scoreOf(table, 'p2'))
        const scoreMotion = await table.scoreMotion('p2')
        let sent: string[] = []
        const flights = await table.flightsOf(async () => {
            sent = await sentBy(table, () => pressOnBoard(table, sword(table)))
        })
        expect(sent).toEqual([ActionType.CommitAttack])
        expect(flights).toEqual(
            expect.arrayContaining(["pawns: Ana's knight pawn", scoreMotion, 'goods: saltpeter'])
        )
        await table.settled()
        await expect(table.page.locator('[data-world="pawn:p1:1"]')).toHaveCount(0)
        expect(Number(await scoreOf(table, 'p2'))).toBe(scoreBefore + 2)
        await expect(table.chip('military:1')).toHaveAttribute('aria-label', 'Service space 1')
    }
)

for (const { name, extras, totals, won } of [
    { name: 'a fight held', extras: [], totals: ['3', '3'], won: false },
    { name: 'a fight won', extras: ['Add saltpeter', Sword], totals: ['5', '3'], won: true }
]) {
    scenario(
        `S36 R-4.8.2 Contract, Animation plan: ${name}: the tally alone tells both totals, and rests before anything flies`,
        'conquer-commit',
        async (table) => {
            const { page } = table
            for (const label of extras) {
                await table.press(commitPress(table, label))
            }
            const frames = await fightFrames(table, () => sword(table).click())
            const told = frames.filter(({ sent, totals: now }) => sent && now.length > 0)
            expect(told.length).toBeGreaterThan(0)
            for (const { totals: now } of told) {
                expect(now).toEqual(totals)
            }
            expect(frames.flatMap(({ overTheSpace }) => overTheSpace)).toEqual([])
            const from = told[0].at
            expect(frames.some(({ flights }) => flights.includes('pawns'))).toBe(won)
            const flies = frames.find(({ flights }) => flights.length > 0)
            const until = (flies ?? told.at(-1))?.at ?? from
            expect(until - from).toBeGreaterThanOrEqual(LeastTallyMs)
            // R-4.8.2
            await expect(table.spokenLine()).toHaveText(won ? '' : /the defence held/)
            await table.press(page.getByRole('tab', { name: 'History' }))
            const logged = await (
                await wholeLog(page)
            )
                .locator('[data-action-line]')
                .evaluateAll((lines) => lines.map((line) => line.getAttribute('data-action-line')))
            expect(logged.join('\n')).toContain(
                won
                    ? 'attack 5, defence 3: the attack won'
                    : 'attack 3, defence 3: the defence held'
            )
        }
    )
}

scenario(
    'S36 R-4.8.2 The commit with saltpeter and two weapon writs: rows that press, cross and fit',
    'conquer-commit-writs',
    async (table) => {
        await expect(commitRow(table, 'saltpeter')).toHaveCount(1)
        await expect(commitRow(table, 'writ.mandate.1')).toHaveCount(1)
        await expect(commitRow(table, 'writ.mandate.3')).toHaveCount(1)
        const chips = onBoard(table, '[data-commit-chip] [role="button"]')
        const crosses = onBoard(table, '[data-commit-row] [data-decline] [role="button"]')
        await expectPickFramed(table)
        await shot(table, 'commit-rows')
        // R-4.8.2
        await table.boardAtRest()
        for (const one of [...(await chips.all()), sword(table)]) {
            await expect(one).toBeInViewport()
        }
        await expect(table.page.locator('[data-flat-writs], [data-writs-fold]')).toBeInViewport()
        await expectApart(table, onBoard(table, '[data-commit-row] > g'), [tally(table)])
        await expectPressable(table, chips)
        await expectPressable(table, crosses)
        await expectPressable(table, sword(table))

        // R-4.8.2 Each press adds one saltpeter, up to the most; then the chip greys.
        const before = Number(await total(table, 'attack').textContent())
        let added = 0
        while (
            (await commitChip(table, 'Add saltpeter').locator('[data-chip-spent]').count()) === 0
        ) {
            await table.press(addSaltpeter(table))
            added += 1
            expect(added).toBeLessThanOrEqual(4)
        }
        await expect(total(table, 'attack')).toHaveText(String(before + added))
        await expect(addSaltpeter(table)).toHaveCount(0)
        await table.press(crossOf(table, 'saltpeter'))
        await expect(commitRow(table, 'saltpeter')).toHaveCount(0)
        await expect(total(table, 'attack')).toHaveText(String(before))
        await table.press(table.undo())
        await expect(commitRow(table, 'saltpeter')).toHaveCount(1)
        await expect(total(table, 'attack')).toHaveText(String(before + added))

        await table.press(commitPress(table, Bow))
        await expect(commitRow(table, 'writ.mandate.1')).toHaveCount(0)
        await expect(commitRow(table, 'writ.mandate.3')).toHaveCount(1)
        await table.press(commitPress(table, 'Turn in iron: +2 attack'))
        await expect(commitRow(table, 'writ.mandate.3')).toHaveCount(0)
        await expect(tally(table).locator('[data-tally-entry="weapon"]')).toHaveCount(2)
        await expect(total(table, 'attack')).toHaveText(String(before + added + 3))
        await expectPickFramed(table)
        await shot(table, 'commit-two-weapons')
        expect(await sentBy(table, () => pressOnBoard(table, sword(table)))).toEqual([
            ActionType.CommitAttack
        ])
        const last = await table.page.evaluate(() => window.feudumFixture.host.actions.at(-1))
        expect(last).toMatchObject({
            type: ActionType.CommitAttack,
            saltpeter: added,
            weapons: [
                { writId: 'writ.mandate.1', alternative: 'writ.mandate.1.alt.1' },
                { writId: 'writ.mandate.3', alternative: 'writ.mandate.3.alt.2' }
            ]
        })
    },
    EveryWidth
)

scenario(
    'S36 R-4.8.2 A weapon row closed by its cross takes nothing; Undo opens it again',
    'conquer-commit-writs',
    async (table) => {
        const before = Number(await total(table, 'attack').textContent())
        await table.press(crossOf(table, 'writ.mandate.1'))
        await expect(commitRow(table, 'writ.mandate.1')).toHaveCount(0)
        await expect(total(table, 'attack')).toHaveText(String(before))
        await table.press(table.undo())
        await expect(commitRow(table, 'writ.mandate.1')).toHaveCount(1)
    }
)

scenario(
    'S37 R-4.8.2 A losing attack with nothing to add: the sword is broken in a dull red ring, and still sends',
    'conquer-broken',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick(AnaKnight)
        await expect(swordLook(table)).toHaveAttribute('data-fight-send', 'broken')
        await expect(swordLook(table).locator('[data-broken-sword]')).toHaveCount(1)
        await expect(tally(table).locator('[data-wins]')).toHaveAttribute(
            'data-tally-total',
            'defence'
        )
        await expectPickFramed(table)
        await expectPressable(table, sword(table))
        await shot(table, 'broken')
        expect(await sentBy(table, () => pressOnBoard(table, sword(table)))).toEqual([
            ActionType.Conquer
        ])
    },
    EveryWidth
)

scenario(
    'S37 R-4.8.1 A monster target: its tab, and the tally counts it',
    'conquer-monster',
    async (table) => {
        await table.playCard('Conquer')
        await expect(table.chip(AnaBehemoth)).toHaveAttribute('data-chip', 'tab')
        await expectPickFramed(table)
        await expectApart(table, tabs(table), [litRings(table)])
        await table.pressPick(AnaBehemoth)
        await expect(
            tally(table).locator('[data-tally-side="defence"] [data-tally-entry="monster"]')
        ).toHaveCount(1)
        await expectPickFramed(table)
        await shot(table, 'monster')
        expect(await sentBy(table, () => pressOnBoard(table, sword(table)))).toEqual([
            ActionType.Conquer
        ])
    },
    EveryWidth
)

scenario(
    'S37 R-4.8.3 Feudum conquest',
    'conquer-feudum',
    async (table) => {
        const disc = table.page.locator(DiscWorld)
        const ruler = table.page.locator(RulerWorld).locator('svg[aria-label]')
        const feudum = await disc.innerHTML()
        await expect(ruler).toHaveAttribute('aria-label', "Ana's influence marker")
        await expect(table.page.locator(SerfWorld).locator('svg[aria-label]')).toHaveAttribute(
            'aria-label',
            "Bram's influence marker"
        )
        await table.playCard('Conquer')
        await table.pressPick(AnaFeudum)
        await expect(
            tally(table).locator('[data-tally-side="attack"] [data-tally-entry="marker"]')
        ).toHaveCount(1)
        await expect(
            tally(table).locator('[data-tally-side="defence"] [data-tally-entry="feudum"]')
        ).toHaveCount(1)
        // No hover opens the glass over a pick's controls, not the pointer left resting where it
        // pressed, nor one moved onto a disc after.
        await expect(enlarged(table.page)).toHaveCount(0)
        if (!table.phone) {
            await table.page.locator('[data-board-surface] [data-open-site]').first().hover()
            await table.settled()
            await expect(enlarged(table.page)).toHaveCount(0)
        }
        await expectPickFramed(table)
        await shot(table, 'feudum')
        await pressOnBoard(table, sword(table))
        await table.showSeat('p1')
        await pressOnBoard(table, answerCross(table))
        await table.showSeat('p2')
        await table.press(addSaltpeter(table))
        await expectTotals(table, 5, 4)
        const flights = await table.flightsOf(() => pressOnBoard(table, sword(table)))
        expect(flights).toEqual(
            expect.arrayContaining([
                'board: disc:space.forest.2',
                'board: marker:space.forest.2:ruler',
                "markers: Ana's influence marker"
            ])
        )
        await table.settled()
        expect(await disc.innerHTML()).not.toBe(feudum)
        await expect(table.page.locator(SerfWorld)).toHaveCount(0)
        await expect(ruler).toHaveAttribute('aria-label', "Bram's influence marker")
        await table.press(table.page.getByRole('tab', { name: 'History' }))
        const logged = await (
            await wholeLog(table.page)
        )
            .locator('[data-action-line]')
            .evaluateAll((lines) => lines.map((line) => line.getAttribute('data-action-line')))
        expect(logged).toContain(
            'You added 1 saltpeter · attack 5, defence 4: the attack won · +4 vp · the feudum at the second forest from the left fell to an outpost · markers home: Ana 1 · You became ruler of the outpost · You became Knight master; Ana dropped to journeyman'
        )
    },
    EveryWidth
)

scenario(
    'S38 R-3.13 Conquer and Starve lit together: solid and dashed rings, tabs apart; the staged target decides the Action',
    'starve-asks',
    async (table) => {
        await table.playCard('Conquer')
        await expect(table.rowIn('modes', Starve)).toHaveCount(0)
        await expect(table.chip(BramSerf)).toHaveAttribute('aria-label', Starve)
        await expect(table.chip(BramSerf).locator('[data-starved-food]')).toHaveCount(1)
        await expect(table.pick(BramSerf).locator('rect[stroke-dasharray]').first()).toBeAttached()
        await expect(table.chip(BramFarmer)).toHaveAttribute('data-chip', 'tab')
        await expect(table.pick(BramFarmer).locator('rect[stroke-dasharray]')).toHaveCount(0)
        await expectPickFramed(table)
        await expectApart(table, tabs(table), [litRings(table)])
        await expectPressable(table, litButtons(table))
        await shot(table, 'both-lit')

        expect(await sentBy(table, () => table.pressPick(BramSerf))).toEqual([])
        await expect(starveSend(table)).toHaveCount(1)
        await expect(tally(table)).toHaveCount(0)
        await expectPickFramed(table)
        await expectPressable(table, starveSend(table))
        await shot(table, 'starve-staged')
        expect(await sentBy(table, () => table.pressPick(BramFarmer))).toEqual([])
        await expect(starveSend(table)).toHaveCount(0)
        await expect(tally(table)).toHaveCount(1)
        await expect(table.pick(BramSerf)).toHaveAttribute('data-pick-role', 'lit')
        await expectPickFramed(table)
        await shot(table, 'staged-beside-starve')
        expect(await sentBy(table, () => pressOnBoard(table, sword(table)))).toEqual([
            ActionType.Conquer
        ])
    },
    EveryWidth
)

scenario(
    'S38 R-3.14.2 The Starve sent asks Bram alone; the others see no answer',
    'starve-asks',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick(BramSerf)
        expect(await sentBy(table, () => pressOnBoard(table, starveSend(table)))).toEqual([
            ActionType.StarveThePeople
        ])
        expect(await table.activeSeats()).toEqual(['p2'])
        await expect(table.undo()).toBeVisible()
        await expect(answerChip(table)).toHaveCount(0)
        expect(await defendCardsSeen(table, 'p2')).toBe(0)

        await table.showSeat('p3')
        await expect(answerChip(table)).toHaveCount(0)
        expect(await defendCardsSeen(table, 'p2')).toBe(0)

        await table.showSeat('p2')
        await expect(answerCross(table)).toBeVisible()
    }
)

scenario(
    'S38 R-3.14.2 Undo after the Starve is sent takes it back until the answer',
    'starve-asks',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick(BramSerf)
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(starveSend(table)).toHaveCount(0)
        await table.pressPick(BramSerf)
        await pressOnBoard(table, starveSend(table))
        await table.press(table.undo())
        await expect(table.card('Conquer')).toBeVisible()
        expect(await table.activeSeats()).toEqual(['p1'])
    }
)

scenario(
    'S38 R-3.14.2 A sealed marker is never lit for later starves',
    'starve-sealed',
    async (table) => {
        await table.playCard('Conquer')
        const lit = await table.litChips()
        expect(lit['marker:space.forest.3:p2:serf']).toBe(Starve)
        expect(lit[BramSerf]).toBeUndefined()
        await expect(table.pick(BramSerf)).not.toHaveAttribute('data-pick-role', 'lit')
    }
)

async function sealsHeld(table: ScenarioTable): Promise<number> {
    const panel = await table.seatPanel('p2')
    const seals = panel.locator('[data-seals]')
    const held = (await seals.count()) > 0 ? await seals.getAttribute('data-seals') : '0'
    await table.closeSeatPanel()
    return Number(held)
}

scenario('S39 R-3.14.2 Reclaim the seal', 'starve-reclaim', async (table) => {
    await expect(table.page.locator(SerfWorld).locator('[data-immune]')).toHaveCount(1)
    expect(await sealsHeld(table)).toBe(0)
    const flights = await table.flightsOf(() => table.pressPick('seal:space.forest.2:serf'))
    expect(flights).toContain("seals: king's seal")
    await table.settled()
    await expect(table.page.locator(SerfWorld).locator('[data-immune]')).toHaveCount(0)
    await expect(table.row('Immunity 1')).toHaveCount(0)
    expect(await sealsHeld(table)).toBe(1)
})

scenario(
    "S64 R-3.14.2 Replay a turn that reclaims the seal: it flies from where the serf's is drawn",
    'starve-reclaim',
    async (table) => {
        await table.pressPick('seal:space.forest.2:serf')
        await table.settled()
        await table.playCard('Migrate')
        await table.pressPick('space:space.forest.2')
        await table.press(table.popupRowStarting('Farmer, '))
        expectReplayLands(await replayLast(table, `${SerfWorld} [data-immune]`))
    }
)

scenario(
    "S64 R-3.14.2 Replay a Royal Immunity answer: the seal slides in where the serf's is drawn",
    'starve-asks',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick(BramSerf)
        await pressOnBoard(table, starveSend(table))
        await table.showSeat('p2')
        await pressOnBoard(table, answerChip(table))
        expectReplayLands(await replayLast(table, `${SerfWorld} [data-immune]`))
    }
)

scenario(
    'S64 R-4.8.3 Replay a feudum conquest: the serf’s marker leaves from where its space drew it',
    'conquer-feudum',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick(AnaFeudum)
        await pressOnBoard(table, sword(table))
        await table.showSeat('p1')
        await pressOnBoard(table, answerCross(table))
        await table.showSeat('p2')
        await table.press(addSaltpeter(table))
        await pressOnBoard(table, sword(table))
        expectReplayLands(await replayLast(table, '[data-world^="marker:space.forest.2"]'))
    }
)

const boardHeight = async (table: ScenarioTable): Promise<number> => {
    await table.boardAtRest()
    const box = await table.page.locator('[data-board-view]').boundingBox()
    return box?.height ?? 0
}

scenario(
    'S36 R-4.8.2 Contract, Phone layout: with the commit open the desk board keeps two thirds of its resting height',
    'conquer-asks',
    async (table) => {
        const resting = await boardHeight(table)
        expect(resting).toBeGreaterThan(0)
        await openFixture(table.page, 'conquer-commit-writs')
        await expect(commitRow(table, 'saltpeter')).toHaveCount(1)
        expect(await boardHeight(table)).toBeGreaterThanOrEqual((resting * 2) / 3)
    },
    ['desk', 'tablet']
)
