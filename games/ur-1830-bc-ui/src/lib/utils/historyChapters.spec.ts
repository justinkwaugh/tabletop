import { describe, expect, it } from 'vitest'
import { Prng, type GameAction } from '@tabletop/common'
import { ActionType, isEndStateTurn, isPayTribute, isRevolt } from '@tabletop/ur-1830-bc'
import { Table } from '@tabletop/ur-1830-bc/testing'
import { describeAction } from './describe.js'
import { HistoryPhase, historyChapters, type HistoryBlock } from './historyChapters.js'

const nameOf = (playerId: string) => playerId.toUpperCase()

// A bot game's record, every action the engine processed.
function playedRecord(players: number, seed: number, moves: number): GameAction[] {
    const table = new Table(players, seed)
    const random = new Prng({ seed, invocations: 0 })
    for (let move = 0; move < moves && table.state.result === undefined; move++) {
        table.playBot(random)
    }
    return table.processed
}

const blocksOf = (actions: GameAction[]) =>
    historyChapters(actions, nameOf).flatMap((round) =>
        round.phases.flatMap((chapter) => chapter.blocks.map((block) => ({ chapter, block })))
    )

describe('the grouped history', () => {
    const actions = playedRecord(4, 5, 600)

    it('records every action that says something, once and in order', () => {
        const shown = blocksOf(actions).flatMap(({ block }) =>
            block.lines.map((line) => line.action.id)
        )
        const said = actions
            .filter((action) => describeAction(action, nameOf) !== undefined)
            .map((action) => action.id)
        expect(shown.filter((id) => said.includes(id))).toEqual(said)
        expect(new Set(shown).size).toBe(shown.length)
    })

    it('numbers the rounds in order, the nations divided first', () => {
        const rounds = historyChapters(actions, nameOf)
        expect(rounds[0].round).toBe(0)
        expect(rounds[0].phases.map((chapter) => chapter.phase)).toEqual([HistoryPhase.Division])
        expect(rounds.map((round) => round.round)).toEqual(rounds.map((_, index) => index))
        for (const round of rounds.slice(1)) {
            expect(round.phases[0].phase).toBe(HistoryPhase.Settlement)
        }
    })

    it('gives each state its turn in the order tribute fixed', () => {
        const rounds = historyChapters(actions, nameOf)
        for (const round of rounds) {
            const development = round.phases.find(
                (chapter) => chapter.phase === HistoryPhase.Development
            )
            if (!development) continue
            const tribute = actions.find(
                (action) =>
                    isPayTribute(action) &&
                    development.blocks.some((block) =>
                        block.lines.some((line) => line.action.id === action.id)
                    )
            )
            const order = tribute && isPayTribute(tribute) ? tribute.metadata?.order : undefined
            const states = development.blocks.flatMap((block) =>
                block.kind === 'state' ? [block.kingdomId] : []
            )
            if (order) expect(order.slice(0, states.length)).toEqual(states)
        }
        const turnsEnded = actions.filter(
            (action) => isEndStateTurn(action) || isRevolt(action)
        ).length
        const stateBlocks = blocksOf(actions).filter(({ block }) => block.kind === 'state')
        expect(stateBlocks.length).toBeGreaterThanOrEqual(turnsEnded)
    })

    it("leaves the actor's name out of their own turn", () => {
        const turns = blocksOf(actions)
            .map(({ block }) => block)
            .filter(
                (block): block is Extract<HistoryBlock, { kind: 'player' }> =>
                    block.kind === 'player'
            )
        expect(turns.length).toBeGreaterThan(0)
        for (const turn of turns) {
            for (const line of turn.lines) {
                expect(line.text.startsWith(nameOf(turn.playerId))).toBe(false)
                expect(line.text.charAt(0)).toBe(line.text.charAt(0).toUpperCase())
            }
        }
    })

    it('says passes one after another together', () => {
        const passes = blocksOf(actions).filter(({ block }) => block.kind === 'passes')
        expect(passes.some(({ block }) => block.lines.length > 1)).toBe(true)
        for (const { block } of passes) {
            for (const line of block.lines) {
                expect([ActionType.PassNations, ActionType.PassSettlement]).toContain(
                    line.action.type
                )
            }
        }
    })
})
