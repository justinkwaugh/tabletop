import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ActionSource, GameEngine } from '@tabletop/common'
import {
    ActionType,
    cardPower,
    HydratedZarcanaGameState,
    legalUses,
    Power,
    ZarcanaGameStateValidator,
    ZarcanaRuntime
} from '@tabletop/zarcana'

// Built from this file's path: the client build Vitest runs turns new URL(..., import.meta.url)
// into an asset lookup.
const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '../../scenarios')

const files = readdirSync(FOLDER).filter((name) => name.endsWith('.json'))

describe('the scenarios the harness offers', () => {
    it.each(files)(
        '%s is a position to start from, written by scripts/build-scenarios.mjs',
        (name) => {
            const { game, state, actions } = JSON.parse(readFileSync(join(FOLDER, name), 'utf8'))
            expect(ZarcanaGameStateValidator.Check(state)).toBe(true)
            expect(game.id).toBe(`scenario-${name.replace(/\.json$/, '')}`)
            expect(state.gameId).toBe(game.id)
            expect(actions).toEqual([])
        }
    )

    it.each(files)('%s has every card once', (name) => {
        const { state } = JSON.parse(readFileSync(join(FOLDER, name), 'utf8'))
        const { board, deck, discard, factions, hiddenCards } = new HydratedZarcanaGameState(state)
        const cards = [
            ...board.territories.flatMap((territory) => territory.layers),
            ...factions.flatMap((faction) => faction.knownHand()),
            ...hiddenCards.map((hidden) => hidden.cardId),
            ...deck.items,
            ...discard
        ].filter((card) => typeof card === 'number')
        expect(cards).toHaveLength(new Set(cards).size)
    })
})

// Every power has one of its own, on the card in the middle.
const powers = files.filter((name) => /^(suit|major|extra)-(?!cards)/.test(name))

describe('the scenarios for each power', () => {
    it.each(powers)('%s opens on a card with something for its power to do', (name) => {
        const { game, state } = JSON.parse(readFileSync(join(FOLDER, name), 'utf8'))
        const activate = {
            id: 'activate',
            gameId: game.id,
            type: ActionType.ActivateTerritory,
            source: ActionSource.User,
            playerId: 'player-1',
            factionId: 0,
            x: 0,
            y: 0
        }
        const { updatedState } = new GameEngine(ZarcanaRuntime).executeCanonicalAction({
            game,
            state,
            action: activate
        })
        const after = new HydratedZarcanaGameState(updatedState)
        const frame = after.requireFrame()
        if (frame.power !== Power.Fool) expect([...legalUses(after)]).not.toEqual([])
    })

    it('covers every power', () => {
        const shown = powers.map((name) => {
            const { state } = JSON.parse(readFileSync(join(FOLDER, name), 'utf8'))
            return cardPower(
                new HydratedZarcanaGameState(state).board.faceUpCard({ x: 0, y: 0 }) ?? -1
            )
        })
        expect(new Set(shown)).toEqual(new Set(Object.values(Power)))
    })
})
