// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { HydratedRoadsAndBoatsGameState, Phase } from '@tabletop/roads-and-boats'
import { playedTogether } from '../../testing/playedTogether.js'
import { scenarioFile } from '../../testing/scenarios.js'
import { reasonsToWait, type Aim, type Obstacle } from './waitWords.js'

type Waiting = {
    me?: string
    phases?: Record<string, Phase>
    ahead?: readonly string[]
    undecided?: readonly string[]
    producers?: readonly string[]
    aim?: Aim
}

function reasons({
    me = 'ben',
    phases = {},
    ahead = [],
    undecided = [],
    producers = [],
    aim = 'here'
}: Waiting): string[] {
    const { state } = scenarioFile('building')
    playedTogether(state)
    for (const player of state.players) {
        player.phase = phases[player.playerId] ?? Phase.Building
    }
    const hydrated = new HydratedRoadsAndBoatsGameState(state)
    return told(hydrated, me, [{ aim, holders: { ahead, undecided }, producers }])
}

function told(
    state: HydratedRoadsAndBoatsGameState,
    playerId: string,
    obstacles: readonly Obstacle[]
): string[] {
    return reasonsToWait(state, playerId, obstacles).map(
        ({ playerIds, words }) => `${playerIds.join(' and ')} ${words}`
    )
}

describe('why a player waits', () => {
    it('names the phase that somebody else is still in', () => {
        const phases = { ann: Phase.Production, cleo: Phase.Movement }
        expect(reasons({ phases, ahead: ['ann', 'cleo'], aim: 'there' })).toEqual([
            'ann is still producing and could come there.',
            'cleo is still moving and could come there.'
        ])
    })

    it('names who comes first in the same phase', () => {
        expect(reasons({ ahead: ['ann'] })).toEqual(['ann plays before you and could come here.'])
        expect(reasons({ me: 'cleo', ahead: ['ann', 'ben'], aim: 'school' })).toEqual([
            'ann and ben play before you and could build this school.'
        ])
    })

    it('asks a manager of whoever plays later', () => {
        const phases = { ann: Phase.Production, ben: Phase.Production, cleo: Phase.Production }
        expect(reasons({ phases, ahead: ['cleo'] })).toEqual([
            'cleo has to say first whether the manager works here.'
        ])
    })

    it('says that the order can still change, once for each player', () => {
        expect(reasons({ ahead: ['ann'], undecided: ['ann', 'cleo'] })).toEqual([
            'ann plays before you and could come here.',
            'cleo can still ask for a new order of play.'
        ])
        expect(reasons({ undecided: ['ann', 'cleo'] })).toEqual([
            'ann and cleo can still ask for a new order of play.'
        ])
    })

    it('says who still produces where a transporter wants to go', () => {
        const phases = { ann: Phase.Production, ben: Phase.Movement }
        const held: Waiting = { phases, producers: ['ann'], aim: 'there' }
        expect(reasons(held)).toEqual(['ann is still producing there.'])
        expect(reasons({ ...held, ahead: ['ann'] })).toEqual([
            'ann is still producing and could come there.'
        ])
    })

    it('tells the tile the player leaves from the one they go to', () => {
        const { state } = scenarioFile('building')
        playedTogether(state)
        const phases = [Phase.Production, Phase.Movement, Phase.Movement]
        state.players.forEach((player, index) => (player.phase = phases[index]))
        const undecided = ['cleo']
        expect(
            told(new HydratedRoadsAndBoatsGameState(state), 'ben', [
                { aim: 'here', holders: { ahead: [], undecided }, producers: ['ann'] },
                { aim: 'there', holders: { ahead: ['ann'], undecided } }
            ])
        ).toEqual([
            'ann is still producing here.',
            'ann is still producing and could come there.',
            'cleo can still ask for a new order of play.'
        ])
    })

    it('leaves out the player who asks for an exchange', () => {
        expect(reasons({ me: 'ben', ahead: ['ben', 'ann'], aim: 'exchange' })).toEqual([
            'ann has to finish first.'
        ])
    })
})
