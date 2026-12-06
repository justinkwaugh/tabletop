import { describe, expect, it } from 'vitest'
import {
    ActionSource,
    PlayerUndoRestriction,
    playerUndoRestriction,
    type GameAction
} from '@tabletop/common'
import { ActionType } from '@tabletop/locomotive-werks'
import { UndoBlock, lastMoveUndo } from './undoBlock.js'

type Step = {
    type: ActionType
    playerId?: string
    system?: boolean
    reveals?: boolean
}

function actions(...steps: Step[]): GameAction[] {
    return steps.map((step, index) => ({
        id: `a-${index}`,
        gameId: 'lw',
        index,
        type: step.type,
        source: step.system ? ActionSource.System : ActionSource.User,
        ...(step.playerId ? { playerId: step.playerId } : {}),
        ...(step.reveals ? { revealsInfo: true } : {})
    }))
}

const develop = (playerId: string, reveals = false): Step => ({
    type: ActionType.Develop,
    playerId,
    reveals
})
const buy = (playerId: string): Step => ({ type: ActionType.ExpandCapacity, playerId })
const sell = (playerId: string): Step => ({ type: ActionType.Ship, playerId })
const autoSell = (playerId: string): Step => ({ type: ActionType.Ship, playerId, system: true })
const taxes: Step = { type: ActionType.PayTaxes, system: true }
const market = (reveals: boolean): Step => ({
    type: ActionType.AdjustMarket,
    system: true,
    reveals
})

describe('why Undo cannot reach the last move', () => {
    it('says new round when Market Demands rolled since, before a rolled die or others playing', () => {
        const played = actions(
            develop('dana', true),
            sell('dana'),
            sell('rhys'),
            taxes,
            market(true)
        )
        expect(lastMoveUndo(played, 'dana')).toEqual({ index: 1, block: UndoBlock.NewRound })
        // The platform stops at the first restriction it meets: Rhys's sale.
        expect(playerUndoRestriction(played.slice(1), played[1], 'dana')).toBe(
            PlayerUndoRestriction.OtherPlayersActions
        )
    })

    it('says die rolled when the move rolled a die, before others playing', () => {
        const played = actions(buy('rhys'), develop('dana', true), buy('ann'), buy('rhys'))
        expect(lastMoveUndo(played, 'dana')).toEqual({ index: 1, block: UndoBlock.DieRolled })
    })

    it('says others played when another player acted after the move', () => {
        const played = actions(buy('dana'), buy('rhys'), sell('ann'))
        expect(lastMoveUndo(played, 'dana')).toEqual({
            index: 0,
            block: UndoBlock.OthersPlayed
        })
    })

    it('names no reason while Undo reaches the move: automatic sales and a market that rolled nothing do not stop it', () => {
        const played = actions(sell('rhys'), sell('dana'), autoSell('ann'), taxes, market(false))
        expect(lastMoveUndo(played, 'dana')).toEqual({ index: 1 })
        expect(playerUndoRestriction(played.slice(1), played[1], 'dana')).toBeUndefined()
    })

    it('finds no move for a player who has made none', () => {
        expect(lastMoveUndo(actions(buy('rhys'), sell('ann')), 'dana')).toBeUndefined()
        expect(lastMoveUndo([], 'dana')).toBeUndefined()
    })

    it('in hotseat play takes any seat’s last move, which only a rolled die stops', () => {
        expect(lastMoveUndo(actions(buy('dana'), buy('rhys')))).toEqual({ index: 1 })
        expect(lastMoveUndo(actions(develop('dana'), develop('rhys', true)))).toEqual({
            index: 1,
            block: UndoBlock.DieRolled
        })
        expect(lastMoveUndo(actions(sell('rhys'), taxes, market(true)))).toEqual({
            index: 0,
            block: UndoBlock.NewRound
        })
        expect(lastMoveUndo(actions(taxes))).toBeUndefined()
    })

    it('agrees with the platform on whether Undo reaches the player’s move, whatever was played since', () => {
        const alphabet: Step[] = [
            buy('dana'),
            develop('dana', true),
            buy('rhys'),
            develop('rhys', true),
            autoSell('ann'),
            market(true),
            market(false)
        ]
        const sequences = (length: number): Step[][] =>
            length === 0
                ? [[]]
                : sequences(length - 1).flatMap((rest) => alphabet.map((step) => [...rest, step]))
        for (const sequence of sequences(4)) {
            const played = actions(...sequence)
            const move = lastMoveUndo(played, 'dana')
            if (!move) {
                expect(sequence.some((step) => step.playerId === 'dana' && !step.system)).toBe(
                    false
                )
                continue
            }
            const restriction = playerUndoRestriction(
                played.slice(move.index),
                played[move.index],
                'dana'
            )
            expect(move.block === undefined).toBe(restriction === undefined)
        }
    })
})
