import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { assertExists, type GameAction } from '@tabletop/common'
import { Good, MILESTONES, isServeDinner } from '@tabletop/food-chain-magnate'
import { countOf, list, tell } from './describe.js'
import { HistoryPhase, consequences, historyRounds, milestonesReached } from './history.js'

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
        expect(ending([])).toBe('The bank breaks for good: the game ends')
        expect(ending(['flo'])).toBe('The bank breaks for good: the game ends')
        expect(ending(['flo', 'mel'])).toBe('Only one chain is left in business: the game ends')
        expect(ending(['flo', 'mel', 'vera'])).toBe('Every chain is bankrupt: the game ends')
    })
})
