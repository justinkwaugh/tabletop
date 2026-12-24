import { describe, expect, it } from 'vitest'
import { Prng, Visibility, type GameAction } from '@tabletop/common'
import { isChooseLoyalty, isDeclareLoyalties } from '../actions/loyalty.js'
import { TOPPLES, isTopple } from '../components/cards.js'
import { EMPIRES } from '../components/empires.js'
import { deckSize, loyaltySide } from '../components/setup.js'
import { PaxGameStateValidator, type PaxGameState } from '../model/gameState.js'
import { topplesGone } from '../model/topple.js'
import { botAction } from '../testing/bot.js'
import { chooseLoyalty } from '../testing/position.js'
import { Table, createGame, engine } from '../testing/table.js'
import { ActionType } from './actions.js'
import { PaxRuntime } from './runtime.js'
import { MachineState } from './states.js'

const SPECTATOR: Visibility.Perspective = { kind: 'spectator' }

function playing(playerId: string): Visibility.Perspective {
    return { kind: 'player', playerId }
}

function perspectivesOn(table: Table): Visibility.Perspective[] {
    return [SPECTATOR, ...table.state.players.map((player) => playing(player.playerId))]
}

function owns(perspective: Visibility.Perspective, playerId: string): boolean {
    return perspective.kind === 'player' && perspective.playerId === playerId
}

function seenBy(table: Table, perspective: Visibility.Perspective) {
    return PaxRuntime.visibility.state.project(table.state, perspective, {
        config: table.game.config
    })
}

function toldTo(table: Table, action: GameAction, perspective: Visibility.Perspective) {
    return PaxRuntime.visibility.actions.project(action, perspective, { config: table.game.config })
}

function hypothetical(table: Table, perspective: Visibility.Perspective): PaxGameState {
    return PaxRuntime.exploration.createFromProjectedState({
        game: table.game,
        state: seenBy(table, perspective),
        actions: table.processed.map((action) => toldTo(table, action, perspective)),
        perspective,
        random: new Prng({ seed: 7, invocations: 0 }).random
    })
}

function withOneLoyaltyChosen() {
    const table = new Table(3)
    const chooser = chooseLoyalty(table, 1)
    return { table, chooser, choice: table.processed[0] }
}

function underWay(topples = 0) {
    const table = new Table(4, 12)
    const random = new Prng({ seed: 6, invocations: 0 })
    for (let step = 0; step < 150 || topplesGone(table.state) < topples; step++) {
        if (table.state.result !== undefined) break
        table.playBot(random)
    }
    while (table.state.machineState !== MachineState.Acting && !table.state.result) {
        table.playBot(random)
    }
    return { table, random }
}

describe('what a player is shown', () => {
    it('keeps a chosen loyalty to its owner until all are declared', () => {
        const { table, chooser, choice } = withOneLoyaltyChosen()
        const empire = isChooseLoyalty(choice) ? choice.empire : undefined
        expect(empire).toBeDefined()
        for (const perspective of perspectivesOn(table)) {
            for (const player of seenBy(table, perspective).players) {
                const own = owns(perspective, player.playerId)
                expect(Object.hasOwn(player, 'dealt')).toBe(own)
                expect(player.chosenEmpire).toBe(
                    own && player.playerId === chooser ? empire : undefined
                )
            }
            expect(Object.hasOwn(toldTo(table, choice, perspective), 'empire')).toBe(
                owns(perspective, chooser)
            )
        }

        const dealt = table.state.players.map((player) => player.dealt)
        while (table.state.machineState === MachineState.ChoosingLoyalty) chooseLoyalty(table)
        const declared = table.processed.find(isDeclareLoyalties)
        expect(declared?.revealsInfo).toBe(true)
        expect(seenBy(table, SPECTATOR).players.every((player) => player.loyalty)).toBe(true)
        const seats = declared?.metadata?.declared.map(({ playerId }) => playerId)
        expect(table.state.turnManager.turnOrder).toEqual(seats)
        expect(table.active).toBe(seats?.[0])
        // The numbers beside the loyalties chosen seat the players, from the lowest up.
        const { players } = table.hydrated
        const seat = (playerId: string) => {
            const at = players.findIndex((player) => player.playerId === playerId)
            return loyaltySide(dealt[at] ?? 0, players[at].empire()).seat
        }
        expect(seats?.toSorted((a, b) => seat(a) - seat(b))).toEqual(seats)
    })

    it('says nothing of the Loyalty cards in the order the players are seated', () => {
        const game = createGame(2)
        const orders = Array.from({ length: 40 }, (_, index) => {
            const masterSeed = index.toString(16).padStart(32, '0')
            const { players, turnManager } = engine.startGame(game, { masterSeed }).initialState
            const card = (playerId: string) =>
                players.find((player) => player.playerId === playerId)?.dealt ?? 0
            return card(turnManager.turnOrder[0]) < card(turnManager.turnOrder[1])
        })
        const rising = orders.filter(Boolean).length
        expect(rising).toBeGreaterThan(8)
        expect(rising).toBeLessThan(32)
    })

    it('refuses an empire that is not on the player’s own card', () => {
        const table = new Table(3)
        const choices = table.hydrated.getPlayerState(table.active).loyaltyChoices()
        const other = EMPIRES.find((empire) => !choices.includes(empire))
        const type = ActionType.ChooseLoyalty
        expect(() => table.act(table.active, { type, empire: other })).toThrow(/not on your/)
    })

    it('hides the deck but not its size', () => {
        const { table } = underWay()
        for (const perspective of perspectivesOn(table)) {
            const { deck } = seenBy(table, perspective)
            expect(deck.items).toEqual([])
            expect(deck.remaining).toBe(table.state.deck.remaining)
        }
    })
})

describe('an action on the player’s own device', () => {
    it('runs as it does on the host, until it draws from the deck', () => {
        const { table, random } = underWay()
        const kinds = new Set<boolean>()
        for (let step = 0; step < 60 && table.state.result === undefined; step++) {
            const action = botAction(table.hydrated, table.active, random)
            const perspective = playing(table.active)
            const attempt = () =>
                engine.executeAction({
                    game: table.startedGame,
                    state: seenBy(table, perspective),
                    action,
                    perspective
                })
            const hosted = engine.executeCanonicalAction({
                game: table.game,
                state: table.state,
                action
            })
            const draws = hosted.processedActions.some((processed) => processed.revealsInfo)
            kinds.add(draws)
            if (draws) {
                expect(attempt).toThrow(Visibility.UnavailableProjectedValueError)
                table.state = hosted.updatedState
            } else {
                const local = attempt()
                table.state = hosted.updatedState
                expect(local.updatedState).toEqual(seenBy(table, perspective))
            }
        }
        expect(kinds).toEqual(new Set([true, false]))
    })
})

describe('a hypothetical game', () => {
    it.each([0, 2])('deals an unseen deck with the Topples still to come after %i', (topples) => {
        const { table, random } = underWay(topples)
        const cards = deckSize(table.state.players.length) + TOPPLES.length
        for (const perspective of perspectivesOn(table)) {
            const state = hypothetical(table, perspective)
            expect(PaxGameStateValidator.Check(state)).toBe(true)
            expect(state.deck.items).toHaveLength(table.state.deck.remaining)
            const known = [
                ...state.deck.items,
                ...state.discards,
                ...state.market.flat().flatMap((card) => (card ? [card.cardId] : [])),
                ...state.players.flatMap((player) => [
                    ...player.hand,
                    ...player.prizes,
                    ...player.tableau.map(({ cardId }) => cardId)
                ])
            ]
            expect(new Set(known).size).toBe(cards)
            expect(known.filter(isTopple)).toHaveLength(TOPPLES.length)
        }
        table.state = hypothetical(table, SPECTATOR)
        for (let step = 0; step < 3000 && table.state.result === undefined; step++) {
            table.playBot(random)
        }
        expect(table.state.result).toBeDefined()
    })

    it('gives the players yet to declare a loyalty of their own', () => {
        const { table } = withOneLoyaltyChosen()
        for (const perspective of perspectivesOn(table)) {
            table.state = hypothetical(table, perspective)
            expect(new Set(table.state.players.map((player) => player.dealt)).size).toBe(3)
            const chosen = table.state.players.filter((player) => player.chosenEmpire !== undefined)
            expect(chosen).toHaveLength(1)
        }
    })
})
