import { describe, expect, it } from 'vitest'
import { Contract, MachineState, Style, Suit } from '@tabletop/coiffeur-jass'
import { cardNames } from './cardFaces.js'
import { hasPassed, isDeclarer, standingOf, type StandingTable } from './standing.js'

const players = ['p0', 'p1', 'p2']
const cards = cardNames('swiss')

function choosing(passedIds: string[], chooser: string): StandingTable {
    return {
        machineState: MachineState.ChoosingContract,
        passedIds,
        chooserId: () => chooser
    }
}

const playing: StandingTable = {
    machineState: MachineState.Playing,
    passedIds: ['p0'],
    declarerId: 'p1',
    contract: Contract.Joker,
    declaration: { style: Style.Trumps, trump: Suit.Roses },
    chooserId: () => 'p1'
}

describe('where a player stands', () => {
    it('names the declarer with their contract, and the defenders, while the hand is played', () => {
        expect(players.map((id) => standingOf(playing, id, cards))).toEqual([
            'Defender',
            'Declarer · Joker I as Roses trumps',
            'Defender'
        ])
        expect(players.map((id) => isDeclarer(playing, id))).toEqual([false, true, false])
    })

    it('names who has passed while the contract is chosen', () => {
        const table = choosing(['p0'], 'p1')
        expect(players.map((id) => standingOf(table, id, cards))).toEqual([
            'Passed',
            undefined,
            undefined
        ])
    })

    it('puts the first player in the barrel once all have passed', () => {
        const table = choosing(players, 'p0')
        expect(players.map((id) => standingOf(table, id, cards))).toEqual([
            'In the barrel',
            'Passed',
            'Passed'
        ])
        expect(players.map((id) => hasPassed(table, id))).toEqual([false, true, true])
    })

    it('says nothing once the game is over', () => {
        const over = { ...playing, machineState: MachineState.EndOfGame }
        expect(standingOf(over, 'p1', cards)).toBeUndefined()
    })
})
