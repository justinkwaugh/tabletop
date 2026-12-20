import { assert, GameResult } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { isChooseContract } from '../actions/chooseContract.js'
import { isDealHand } from '../actions/dealHand.js'
import { isEndHand } from '../actions/endHand.js'
import { isSettleSlate } from '../actions/settleSlate.js'
import {
    Deck,
    Direction,
    HandPoints,
    LastTrickPoints,
    pointsOf,
    Suit
} from '../components/cards.js'
import { Contract, ContractValues, Style, trumpOfDeclaration } from '../components/contracts.js'
import { CoiffeurJassGameStateValidator } from '../model/gameState.js'
import { netScore } from '../model/playerState.js'
import {
    choose,
    chooseFirst,
    playFirstLegal,
    playOutGame,
    playOutHand,
    setHands,
    startTestGame,
    step
} from '../util/testHelper.js'
import { ActionType } from './actions.js'
import { GameLength, TieBreak } from './config.js'
import { MachineState } from './states.js'

describe('the deal', () => {
    it('gives each player 12 cards, and the dealer’s left chooses first', () => {
        const session = startTestGame()
        const state = session.state
        const [first, , dealer] = state.turnManager.turnOrder
        expect(state.dealerId).toBe(dealer)
        expect(state.machineState).toBe(MachineState.ChoosingContract)
        expect(session.activePlayerId()).toBe(first)
        const hands = state.players.map((player) => player.hand ?? [])
        expect(hands.map((hand) => hand.length)).toEqual([12, 12, 12])
        expect(new Set(hands.flat()).size).toBe(Deck.length)
    })

    it('passes to the dealer’s left for the next hand', () => {
        const session = startTestGame()
        const [first, second] = session.state.turnManager.turnOrder
        playOutHand(session)
        const deal = session.actions.find(isDealHand)
        expect(deal?.metadata).toEqual({ dealerId: first, deal: 2 })
        expect(session.activePlayerId()).toBe(second)
    })
})

describe('choosing a contract', () => {
    it('lets the declarer lead, playing the contract they declared', () => {
        const session = startTestGame()
        const [first] = session.state.turnManager.turnOrder
        choose(session, Contract.Joker, { style: Style.Slalom, first: Direction.Undenufe })
        const state = session.hydrated()
        expect(state.machineState).toBe(MachineState.Playing)
        expect(state.declarerId).toBe(first)
        expect(state.contract).toBe(Contract.Joker)
        expect(state.currentRule()).toBe(Direction.Undenufe)
        expect(session.activePlayerId()).toBe(first)
    })

    it('passes round the table, and puts the first player in the barrel when all pass', () => {
        const session = startTestGame()
        const [first, second, third] = session.state.turnManager.turnOrder
        for (const playerId of [first, second, third]) {
            expect(session.validActions(playerId)).toEqual([
                ActionType.ChooseContract,
                ActionType.Pass
            ])
            session.act(playerId, ActionType.Pass)
        }
        expect(session.activePlayerId()).toBe(first)
        expect(session.validActions(first)).toEqual([ActionType.ChooseContract])
        expect(() => session.act(first, ActionType.Pass)).toThrow()
        const [chosen] = chooseFirst(session)
        assert(isChooseContract(chosen), 'A contract was chosen')
        expect(chosen.metadata).toEqual({ inBarrel: true })
    })

    it('lets the second player take a contract that the first passed', () => {
        const session = startTestGame()
        const [first, second] = session.state.turnManager.turnOrder
        session.act(first, ActionType.Pass)
        choose(session, Contract.Bells)
        expect(session.hydrated().declarerId).toBe(second)
        expect(session.activePlayerId()).toBe(second)
    })

    it('refuses a contract played the wrong way', () => {
        const session = startTestGame()
        expect(() =>
            choose(session, Contract.Bells, { style: Style.Trumps, trump: Suit.Roses })
        ).toThrow()
        expect(() => choose(session, Contract.Undenufe, { style: Style.Obenabe })).toThrow()
    })

    it('skips a player who has finished, and the last to speak may not pass', () => {
        const session = startTestGame(undefined, { length: GameLength.ShortAcorns })
        const [first, second, third] = session.state.turnManager.turnOrder
        const finish = (playerId: string | undefined) =>
            session.edit((state) => {
                const player = state.players.find((entry) => entry.playerId === playerId)
                assert(player, 'The player is at the table')
                player.slate = state.contracts.map((contract) => ({
                    contract,
                    declaration: { style: Style.Obenabe },
                    written: 50
                }))
            })
        finish(first)
        const state = session.hydrated()
        expect(state.chooserId()).toBe(second)
        expect(state.canPass(second)).toBe(true)
        state.pass(second)
        expect(state.chooserId()).toBe(third)
        expect(state.canPass(third)).toBe(false)

        finish(second)
        const alone = session.hydrated()
        expect(alone.chooserId()).toBe(third)
        expect(alone.canPass(third)).toBe(false)
    })
})

describe('a whole hand', () => {
    it('writes the declarer’s points in their row, and the hand is worth 157', () => {
        const session = startTestGame()
        const [first] = session.state.turnManager.turnOrder
        choose(session, Contract.Roses)
        playOutHand(session)
        const ended = session.actions.find(isEndHand)
        assert(ended?.metadata, 'The hand was scored')
        const { players, written, declarerId, contract } = ended.metadata
        const points = players.reduce((sum, player) => sum + player.points, 0)
        expect(points).toBe(HandPoints)
        expect(declarerId).toBe(first)
        expect(contract).toBe(Contract.Roses)
        const declarer = session.state.players.find((player) => player.playerId === first)
        expect(declarer?.slate).toEqual([{ contract: Contract.Roses, written }])
        expect(session.state.roundManager.series).toHaveLength(2)
    })

    it('lists each player’s point cards and who took the last trick', () => {
        const session = startTestGame()
        playOutHand(session)
        const ended = session.actions.find(isEndHand)
        assert(ended?.metadata, 'The hand was scored')
        const { declaration, players } = ended.metadata
        expect(players.filter((player) => player.lastTrick)).toHaveLength(1)
        for (const player of players) {
            const bonus = player.lastTrick ? LastTrickPoints : 0
            expect(pointsOf(player.pointCards, trumpOfDeclaration(declaration)) + bonus).toBe(
                player.points
            )
        }
    })

    it('pays the Match row when the declarer takes every trick', () => {
        const session = startTestGame()
        const [p0, p1, p2] = session.state.turnManager.turnOrder
        choose(session, Contract.Obenabe)
        setHands(session, {
            [p0]: ['acorns-A', 'acorns-K', 'acorns-O'],
            [p1]: ['acorns-6', 'acorns-7', 'acorns-8'],
            [p2]: ['acorns-9', 'acorns-10', 'acorns-U']
        })
        session.edit((state) => {
            state.tricks = Array.from({ length: 9 }, () => ({
                plays: [
                    { playerId: p0, cardId: 'bells-6' },
                    { playerId: p1, cardId: 'bells-7' },
                    { playerId: p2, cardId: 'bells-8' }
                ],
                winnerId: p0
            }))
        })
        for (const cards of [
            ['acorns-A', 'acorns-6', 'acorns-9'],
            ['acorns-K', 'acorns-7', 'acorns-10'],
            ['acorns-O', 'acorns-8', 'acorns-U']
        ]) {
            for (const [index, cardId] of cards.entries()) {
                session.act([p0, p1, p2][index] ?? p0, ActionType.PlayCard, { cardId })
            }
        }
        const ended = session.actions.find(isEndHand)
        assert(ended?.metadata, 'The hand was scored')
        expect(ended.metadata.written).toBe(257)
        expect(session.state.players.map((player) => [player.sticks, player.potatoes])).toEqual([
            [2, 0],
            [0, 1],
            [0, 1]
        ])
    })

    it('rejects a card that may not be played', () => {
        const session = startTestGame()
        chooseFirst(session)
        const playerId = session.activePlayerId()
        playFirstLegal(session)
        const next = session.activePlayerId()
        const legal = session.hydrated().legalPlays(next)
        const illegal = session.hand(next).find((cardId) => !legal.includes(cardId))
        if (illegal !== undefined) {
            expect(() => session.act(next, ActionType.PlayCard, { cardId: illegal })).toThrow()
        }
        expect(() =>
            session.act(playerId, ActionType.PlayCard, { cardId: session.hand(playerId)[0] })
        ).toThrow()
    })
})

describe('a whole game', () => {
    it('lasts 30 deals, every player playing every contract once', () => {
        const session = startTestGame()
        playOutGame(session)
        const state = session.state
        assert(CoiffeurJassGameStateValidator.Check(state), 'The finished game is canonical')
        expect(state.roundManager.series).toHaveLength(30)
        for (const player of state.players) {
            expect(player.slate.map((cell) => cell.contract).toSorted()).toEqual(
                [...state.contracts].toSorted()
            )
        }
    })

    it('lasts 21 deals in the short game, with its one suit contract and both Jokers', () => {
        const session = startTestGame(undefined, { length: GameLength.ShortBells })
        expect(session.state.totalDeals).toBe(21)
        playOutGame(session)
        expect(session.state.roundManager.series).toHaveLength(21)
        expect(session.state.contracts).toContain(Contract.Bells)
        expect(session.state.contracts).toContain(Contract.SecondJoker)
        expect(session.state.contracts).not.toContain(Contract.Acorns)
    })

    it('pays each untied row when it is complete, and the tied rows after the last deal', () => {
        const session = startTestGame(undefined, { tieBreak: TieBreak.OtherContracts })
        playOutGame(session)
        const state = session.state
        const paidEarly = session.actions.flatMap((action) =>
            isEndHand(action) && action.metadata?.row ? [action.metadata.row] : []
        )
        const settled = session.actions.find(isSettleSlate)
        assert(settled?.metadata, 'The score sheet was settled')
        const tiedLater = session.actions.flatMap((action) =>
            isEndHand(action) && action.metadata?.rowTied ? [action.metadata.contract] : []
        )
        expect(tiedLater.toSorted()).toEqual(
            settled.metadata.rows.map((row) => row.contract).toSorted()
        )
        for (const row of paidEarly) {
            const scores = state.players.map(
                (player) => player.slate.find((cell) => cell.contract === row.contract)?.written
            )
            expect(new Set(scores).size).toBe(3)
        }
        expect(
            [...paidEarly, ...settled.metadata.rows].map((row) => row.contract).toSorted()
        ).toEqual([...state.contracts].toSorted())
        // The state keeps who each row paid; how a tie was broken stays with the actions.
        expect(state.settled).toEqual(
            [...paidEarly, ...settled.metadata.rows].map(({ contract, highId, lowId }) => ({
                contract,
                highId,
                lowId
            }))
        )
        const sticks = state.players.reduce((sum, player) => sum + player.sticks, 0)
        const potatoes = state.players.reduce((sum, player) => sum + player.potatoes, 0)
        expect(sticks).toBe(potatoes)
        const fromHands = session.actions.flatMap((action) =>
            isEndHand(action) ? (action.metadata?.players ?? []) : []
        )
        expect(sticks).toBe(
            fromHands.reduce((sum, player) => sum + player.sticks, 0) +
                state.settled.reduce((sum, row) => sum + ContractValues[row.contract], 0)
        )
        const scores = state.players.map(netScore)
        const best = Math.max(...scores)
        const leaders = state.players.filter((player) => netScore(player) === best)
        expect(state.winningPlayerIds).toEqual(leaders.map((player) => player.playerId))
        expect(state.result).toBe(leaders.length === 1 ? GameResult.Win : GameResult.Draw)
    })
    it('cuts for a tied row as soon as it is complete, from the protected randomness', () => {
        // A seed whose game leaves a row tied.
        const session = startTestGame('0000000000000000000000000000000c', {
            length: GameLength.ShortRoses
        })
        let before = session.state.protectedPrng
        while (
            !session.actions.some(
                (action) => isEndHand(action) && action.metadata?.row?.tieBrokenBy
            )
        ) {
            before = session.state.protectedPrng
            step(session)
        }
        const cut = session.actions.findLast(isEndHand)
        expect(cut?.metadata?.row?.tieBrokenBy).toBe(TieBreak.Random)
        expect(cut?.metadata?.cut?.rounds[0]?.length).toBeGreaterThanOrEqual(2)
        expect(cut?.revealsInfo).toBe(true)
        expect(session.state.protectedPrng).not.toEqual(before)
        playOutGame(session)
        expect(session.actions.find(isSettleSlate)?.metadata?.rows).toEqual([])
        const ordinary = session.actions.filter(
            (action) => isEndHand(action) && !action.metadata?.row?.tieBrokenBy
        )
        expect(ordinary.every((action) => action.revealsInfo === undefined)).toBe(true)
    })
})
