import { describe, expect, it } from 'vitest'
import { GameStatus } from './game.js'
import { callRequestIneligibility, playerVoteIneligibility } from './playerVoteEligibility.js'

const tournament = { tournamentId: 't', stageId: 's', tableId: '00001', scheduleId: 'x' }
const game = { hotseat: false, status: GameStatus.Started }

describe('player vote eligibility', () => {
    it('lets the players of a tournament game vote to undo until it ends, but not call it', () => {
        expect(playerVoteIneligibility({ ...game, tournament })).toBeUndefined()
        expect(playerVoteIneligibility({ ...game, tournament, status: GameStatus.Finished })).toBe(
            'finished tournament games are final'
        )
        expect(callRequestIneligibility({ ...game, tournament })).toBeDefined()
    })

    it('still lets the players of an ordinary game vote to undo once it ends', () => {
        expect(playerVoteIneligibility({ ...game, status: GameStatus.Finished })).toBeUndefined()
    })

    it('lets the players of a knockout game concede, and vote to undo until it ends', () => {
        const knockout = { ...game, tournament, concedable: true as const }
        expect(callRequestIneligibility(knockout)).toBeUndefined()
        expect(playerVoteIneligibility(knockout)).toBeUndefined()
        expect(callRequestIneligibility({ ...knockout, status: GameStatus.Finished })).toBe(
            'the game is over'
        )
    })
})
