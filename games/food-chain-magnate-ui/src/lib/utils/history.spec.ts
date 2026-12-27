import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { assertExists, type GameAction } from '@tabletop/common'
import {
    Good,
    MILESTONES,
    isChooseOrder,
    isCleanUp,
    isPaySalaries,
    isRunCampaigns,
    isStoreGoods,
    isCollectDrinks,
    isHire,
    isProduce,
    isTrain,
    isEndTurn,
    isOpenStructures,
    isServeDinner,
    isSubmitStructure
} from '@tabletop/food-chain-magnate'
import { countOf, list, tell } from './describe.js'
import {
    HistoryPhase,
    consequences,
    historyLine,
    blockEntries,
    campaignRows,
    chapterRows,
    chartGroups,
    dinnerRows,
    entryActions,
    paydayRow,
    frozenGoods,
    historyRounds,
    thrownAway,
    lineCards,
    milestonesReached,
    orderTrack,
    revealedCharts,
    shownActions,
    latestRow,
    dinnerTable,
    milestonesOf
} from './history.js'

const FOLDER = new URL('../../scenarios/', import.meta.url)

const games: [string, GameAction[]][] = readdirSync(FOLDER)
    .filter((name) => name.endsWith('.json'))
    .map((name) => [name, JSON.parse(readFileSync(new URL(name, FOLDER), 'utf8')).actions])

describe('the history of a game', () => {
    it.each(games)('%s keeps every action once and in order', (_name, actions) => {
        const shown = historyRounds(actions).flatMap((round) =>
            round.chapters.flatMap((chapter) => chapter.blocks.flatMap((block) => block.actions))
        )
        expect(shown.map((action) => action.id)).toEqual(actions.map((action) => action.id))
    })

    it.each(games)('%s counts the turns from one after the opening', (_name, actions) => {
        const rounds = historyRounds(actions)
        const turns = rounds.filter((round) => round.round > 0).map((round) => round.round)
        expect(turns).toEqual(turns.map((_turn, index) => index + 1))
        for (const round of rounds.filter((entry) => entry.round > 0)) {
            expect(round.chapters[0].phase).toBe(HistoryPhase.Restructuring)
        }
    })

    it.each(games)('%s groups a working day by chain', (_name, actions) => {
        for (const round of historyRounds(actions)) {
            for (const chapter of round.chapters) {
                for (const block of chapter.blocks) {
                    if (chapter.phase !== HistoryPhase.Working) {
                        expect(block.actions).toHaveLength(1)
                        continue
                    }
                    expect(
                        block.actions.every((action) => action.playerId === block.playerId)
                    ).toBe(true)
                }
            }
        }
    })

    it.each(games)('%s has a line for every action', (_name, actions) => {
        for (const action of actions) {
            const told = tell(action)
            assertExists(told, `No line for ${action.type}`)
            expect(told.text, action.type).not.toBe('')
            expect(told.text, action.type).not.toMatch(/undefined|NaN|\[object/)
            for (const line of consequences(action, (playerId) => playerId)) {
                expect(line, action.type).not.toMatch(/undefined|NaN|\[object/)
            }
        }
    })

    it.each(games)('%s names only milestones of the game', (_name, actions) => {
        const known = new Set(MILESTONES.map((milestone) => milestone.id))
        for (const action of actions) {
            for (const reached of milestonesReached(action)) {
                expect(known.has(reached.milestone)).toBe(true)
                expect(reached.playerId).not.toBe('')
            }
        }
    })

    it.each(games)('%s lays the order of business out place by place', (_name, actions) => {
        for (const round of historyRounds(actions)) {
            for (const chapter of round.chapters) {
                if (chapter.phase !== HistoryPhase.Order) continue
                const track = orderTrack(chapter)
                const chosen = chapter.blocks.flatMap((block) => block.actions)
                expect(track).toHaveLength(chosen.filter(isChooseOrder).length)
                const places = track.map((choice) => choice.position)
                expect(places).toEqual([...places].sort((a, b) => a - b))
            }
        }
    })

    it.each(games)('%s shows each revealed org chart as cards', (_name, actions) => {
        for (const action of actions.filter(isOpenStructures)) {
            const charts = revealedCharts(action)
            expect(charts.map((chart) => chart.playerId)).toEqual(
                action.metadata?.structures.map((structure) => structure.playerId)
            )
            for (const line of consequences(action, (playerId) => playerId)) {
                expect(charts.some((chart) => line.startsWith(`${chart.playerId}:`))).toBe(false)
            }
        }
    })

    it('lets chains with the very same chart share it', () => {
        const reveals = games.flatMap(([, actions]) => actions.filter(isOpenStructures))
        for (const action of reveals) {
            const groups = chartGroups(action)
            expect(groups.flatMap((group) => group.playerIds).sort()).toEqual(
                revealedCharts(action)
                    .map((chart) => chart.playerId)
                    .sort()
            )
            const reached = milestonesReached(action).map((gain) => gain.playerId)
            for (const group of groups.filter((group) => group.playerIds.length > 1)) {
                expect(group.playerIds.some((playerId) => reached.includes(playerId))).toBe(false)
            }
        }
        expect(
            reveals.some((action) => chartGroups(action).some((g) => g.playerIds.length > 1))
        ).toBe(true)
    })

    it.each(games)(
        '%s drops the choosing lines once the org charts are revealed',
        (_name, actions) => {
            for (const round of historyRounds(actions)) {
                for (const chapter of round.chapters) {
                    if (chapter.phase !== HistoryPhase.Restructuring) continue
                    const revealed = chapter.blocks.some((block) =>
                        block.actions.some(isOpenStructures)
                    )
                    const shown = chapter.blocks.flatMap((block) => shownActions(chapter, block))
                    expect(shown.some(isSubmitStructure)).toBe(
                        !revealed &&
                            chapter.blocks.some((block) => block.actions.some(isSubmitStructure))
                    )
                }
            }
        }
    )

    it('keeps the choosing lines while the org charts are still face down', () => {
        const [, actions] = games.find(([, entries]) => entries.some(isSubmitStructure))!
        const choice = actions.findIndex(isSubmitStructure)
        const [round] = historyRounds(actions.slice(0, choice + 1)).slice(-1)
        const chapter = round.chapters.at(-1)!
        const shown = chapter.blocks.flatMap((block) => shownActions(chapter, block))
        expect(shown.at(-1)?.id).toBe(actions[choice].id)
        expect(historyLine(actions[choice])?.text).toBe('chose who would go to work')
    })

    it('shows the staff cards of a working day', () => {
        const actions = games.find(([name]) => name === 'mid-game.json')![1]
        const hire = actions.find(isHire)!
        expect(lineCards(hire)).toEqual({
            cards: [{ type: hire.employee, count: 1 }],
            trained: false
        })
        const train = actions.find((action) => isTrain(action) && action.metadata?.from)
        if (train && isTrain(train)) {
            expect(lineCards(train)?.trained).toBe(true)
            expect(lineCards(train)?.cards.map((card) => card.type)).toEqual([
                train.metadata?.from,
                train.steps.at(-1)?.to
            ])
        }
        const produce = actions.find(isProduce)!
        const cooks = lineCards(produce)?.cards.reduce((total, card) => total + card.count, 0)
        expect(cooks).toBe(produce.orders.length)
    })

    it.each(games)(
        '%s brings a working day’s production together in one entry',
        (_name, actions) => {
            for (const round of historyRounds(actions)) {
                for (const chapter of round.chapters) {
                    if (chapter.phase !== HistoryPhase.Working) continue
                    for (const block of chapter.blocks) {
                        const entries = blockEntries(chapter, block)
                        const made = entries.flatMap((entry) =>
                            'production' in entry ? [entry.production] : []
                        )
                        const producing = block.actions.filter(
                            (action) => isProduce(action) || isCollectDrinks(action)
                        )
                        expect(made).toHaveLength(producing.length > 0 ? 1 : 0)
                        if (made.length === 0) continue
                        expect(made[0].actions).toEqual(producing)
                        const total = made[0].goods.reduce((sum, item) => sum + item.count, 0)
                        const gained = producing.reduce(
                            (sum, action) =>
                                sum +
                                Object.values(
                                    (isProduce(action) || isCollectDrinks(action)
                                        ? action.metadata?.gained
                                        : undefined) ?? {}
                                ).reduce((a, b) => a + b, 0),
                            0
                        )
                        expect(total).toBe(gained)
                    }
                }
            }
        }
    )

    it('draws what a freezer kept and what did not fit as goods', () => {
        const stores = games.flatMap(([, actions]) => actions.filter(isStoreGoods))
        expect(stores.length).toBeGreaterThan(0)
        for (const store of stores) {
            const frozen = frozenGoods(store)!
            const kept = frozen.kept.reduce((sum, item) => sum + item.count, 0)
            expect(kept).toBe(Object.values(store.keep).reduce((a, b) => a + b, 0))
            expect(frozen.thrown.every((item) => item.count > 0)).toBe(true)
        }
        expect(stores.some((store) => frozenGoods(store)!.thrown.length > 0)).toBe(true)
    })

    it('draws the goods a chain without a freezer threw away', () => {
        const cleanUps = games.flatMap(([, actions]) => actions.filter(isCleanUp))
        for (const cleanUp of cleanUps) {
            const recorded = cleanUp.metadata?.thrownAway ?? []
            const drawn = thrownAway(cleanUp)
            expect(drawn.map((entry) => entry.playerId)).toEqual(
                recorded.filter((entry) => entry.goods).map((entry) => entry.playerId)
            )
            for (const entry of drawn) {
                const count = entry.goods.reduce((sum, item) => sum + item.count, 0)
                expect(count).toBe(recorded.find((r) => r.playerId === entry.playerId)?.thrownAway)
            }
            const lines = consequences(cleanUp, (playerId) => playerId)
            for (const entry of drawn) {
                expect(lines.some((line) => line.startsWith(`${entry.playerId} threw away`))).toBe(
                    false
                )
            }
        }
        expect(cleanUps.some((cleanUp) => thrownAway(cleanUp).length > 0)).toBe(true)
    })

    it.each(games)(
        '%s gathers a chain’s hires and its training into one entry each',
        (_name, actions) => {
            for (const round of historyRounds(actions)) {
                for (const chapter of round.chapters) {
                    if (chapter.phase !== HistoryPhase.Working) continue
                    for (const block of chapter.blocks) {
                        const entries = blockEntries(chapter, block)
                        const hires = entries.filter((entry) => 'hires' in entry)
                        const training = entries.filter((entry) => 'training' in entry)
                        expect(hires.length).toBe(block.actions.some(isHire) ? 1 : 0)
                        expect(training.length).toBe(block.actions.some(isTrain) ? 1 : 0)
                        // Every action shown once, in one entry.
                        const shown = entries.flatMap(entryActions).map((action) => action.id)
                        expect(new Set(shown).size).toBe(shown.length)
                    }
                }
            }
        }
    )

    it.each(games)(
        '%s puts chains that did the same at the grand opening on one line',
        (_name, actions) => {
            const opening = historyRounds(actions)[0]?.chapters[0]
            if (opening?.phase !== HistoryPhase.Opening) return
            const entries = chapterRows(opening).flatMap((row) => row.entries)
            // Every action still shown, once, in order.
            expect(entries.flatMap(entryActions)).toEqual(
                opening.blocks.flatMap((block) => shownActions(opening, block))
            )
            // No two neighbouring lines say the same.
            const said = entries.map((entry) =>
                'together' in entry
                    ? entry.together.text
                    : historyLine(entryActions(entry)[0])?.text
            )
            said.slice(1).forEach((text, index) => expect(text).not.toBe(said[index]))
        }
    )

    it('draws dinner, payday and campaigns chain by chain', () => {
        const actions = games.flatMap(([, entries]) => entries)
        for (const dinner of actions.filter(isServeDinner)) {
            expect(dinnerRows(dinner).map((row) => row.playerId)).toEqual(
                dinner.metadata?.earnings.map((earning) => earning.playerId)
            )
            expect(historyLine(dinner)?.text).not.toMatch(/^Dinnertime/)
        }
        for (const pay of actions.filter(isPaySalaries)) {
            const row = paydayRow(pay)!
            expect(row.fired.reduce((sum, card) => sum + card.count, 0)).toBe(
                pay.metadata?.fired.length ?? 0
            )
            if ((pay.metadata?.paid ?? 0) > 0) expect(row.text).toMatch(/^paid \$/)
        }
        for (const run of actions.filter(isRunCampaigns)) {
            expect(campaignRows(run)).toHaveLength(run.metadata?.runs.length ?? 0)
        }
        for (const cleanUp of actions.filter(isCleanUp))
            expect(historyLine(cleanUp)).toBeUndefined()
    })

    it('shows no worker cards for actions recorded before they were kept', () => {
        const { metadata: _kept, ...produce } = games
            .flatMap(([, actions]) => actions)
            .find(isProduce)!
        expect(lineCards(produce)).toBeUndefined()
    })

    it('says nothing of ending the working day unless hires leave', () => {
        const ends = games.flatMap(([, actions]) => actions.filter(isEndTurn))
        expect(ends.length).toBeGreaterThan(0)
        for (const end of ends) {
            const line = historyLine(end)
            if ((end.metadata?.untrained ?? []).length === 0) expect(line).toBeUndefined()
            else expect(line?.text).toMatch(/left untrained/)
        }
    })

    it.each(games)('%s shows the latest action while waiting', (_name, actions) => {
        for (let end = 1; end <= actions.length; end += 5) {
            const played = actions.slice(0, end)
            const row = latestRow(played)
            if (!row) continue
            expect(row.entries).toHaveLength(1)
            const chapter = historyRounds(played).at(-1)!.chapters.at(-1)!
            const shown = chapter.blocks
                .filter((block) => block.id === row.id || !block.playerId)
                .flatMap((block) => shownActions(chapter, block))
            expect(entryActions(row.entries[0])).toContain(shown.at(-1))
        }
    })

    it('shows a hire made after production as the latest while waiting', () => {
        const actions = games.find(([name]) => name === 'mid-game.json')![1]
        const hire = actions.find(isHire)!
        const produce = actions.find(
            (action) => isProduce(action) && action.playerId === hire.playerId
        )!
        const before = actions.slice(0, actions.indexOf(hire))
        const played = [...before, hire, produce, { ...hire, id: `${hire.id}-again` }]
        const [latest] = latestRow(played)!.entries
        expect(entryActions(latest).map((action) => action.id)).toContain(`${hire.id}-again`)
    })

    it('splits dinner into earners and the empty-handed', () => {
        const dinners = games.flatMap(([, actions]) => actions.filter(isServeDinner))
        for (const dinner of dinners) {
            const table = dinnerTable(dinner)
            expect(
                [...table.earners.map((row) => row.playerId), ...table.emptyHanded].sort()
            ).toEqual(
                dinnerRows(dinner)
                    .map((row) => row.playerId)
                    .sort()
            )
            for (const playerId of table.emptyHanded) {
                expect(milestonesOf(dinner, playerId)).toEqual([])
            }
        }
    })

    it('reaches milestones somewhere in the scenarios', () => {
        const reached = games.flatMap(([, actions]) => actions.flatMap(milestonesReached))
        expect(reached.length).toBeGreaterThan(0)
    })
})

describe('the words of a line', () => {
    it('joins a list the way it is read', () => {
        expect(list([])).toBe('')
        expect(list(['Hire'])).toBe('Hire')
        expect(list(['Hire', 'Train'])).toBe('Hire and Train')
        expect(list(['Hire', 'Train', 'Kitchen'])).toBe('Hire, Train and Kitchen')
    })

    it('counts goods with the right plural', () => {
        expect(countOf(1, Good.Burger)).toBe('1 burger')
        expect(countOf(3, Good.Burger)).toBe('3 burgers')
        expect(countOf(2, Good.Pizza)).toBe('2 pizzas')
        expect(countOf(2, Good.Beer)).toBe('2 beer')
        expect(countOf(4, Good.Lemonade)).toBe('4 lemonade')
    })
})

describe('the last dinnertime of a game', () => {
    const dinner = games.flatMap(([, actions]) => actions).find(isServeDinner)

    function ending(bankrupt: string[]) {
        assertExists(dinner?.metadata, 'Some scenario has a dinnertime')
        const earnings = ['flo', 'mel', 'vera'].map((playerId) => ({
            playerId,
            sales: 0,
            coffee: 0,
            tips: 0,
            cfoBonus: 0
        }))
        const last = {
            ...dinner,
            metadata: { ...dinner.metadata, earnings, bankrupt, gameOver: true }
        }
        return consequences(last, (playerId) => playerId).at(-1)
    }

    it('says whether the bank or the bankruptcies ended it', () => {
        expect(ending([])).toBe('The bank broke for good: the game ended')
        expect(ending(['flo'])).toBe('The bank broke for good: the game ended')
        expect(ending(['flo', 'mel'])).toBe('Only one chain was left in business: the game ended')
        expect(ending(['flo', 'mel', 'vera'])).toBe('Every chain was bankrupt: the game ended')
    })
})
