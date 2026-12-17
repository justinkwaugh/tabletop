import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { GameAction } from '@tabletop/common'
import {
    craftsmanCells,
    isPassBid,
    isPlaceCraftsman,
    isRaiseMonument,
    type PassBid
} from '@tabletop/great-zimbabwe'
import { actionStory, storyText, tracedPieces } from './describe.js'

const nameOf = (playerId: string | undefined) => playerId?.toUpperCase() ?? ''

const file = new URL('../../scenarios/game-end.json', import.meta.url)
const actions: GameAction[] = JSON.parse(readFileSync(file, 'utf8')).actions

describe('the story of an action', () => {
    it('leads a raise with the monument at its new level and draws the goods as tiles', () => {
        const raise = actions.find(isRaiseMonument)
        const story = raise && actionStory(raise)
        expect(story?.lead).toEqual({
            kind: 'level',
            level: raise?.metadata?.level,
            playerId: raise?.metadata?.ownerId ?? raise?.playerId
        })
        const tiles = story?.parts.filter((part) => part.kind === 'picture') ?? []
        expect(tiles).toHaveLength(raise?.metadata?.deliveries.length ?? 0)
        expect(story && storyText(story, nameOf)).toMatch(
            /^\S+ raised to level \d with .+ for \d+ cattle/
        )
    })

    it('leads a craftsman placed with its tile', () => {
        const placed = actions.find(isPlaceCraftsman)
        const story = placed && actionStory(placed)
        expect(story?.lead?.kind).toBe('tile')
        expect(story && storyText(story, nameOf)).toMatch(/placed an? .+ for \d+ cattle/)
    })

    it('gives the order of play with the pass that settles it', () => {
        const last = actions.find((action) => isPassBid(action) && action.metadata?.playOrder)
        const story = last && actionStory(last)
        expect(story?.details[0]?.filter((part) => part.kind === 'player')).toHaveLength(
            new Set(actions.map((action) => action.playerId).filter(Boolean)).size
        )
    })
})

describe('the plaques a round of gifts paid out', () => {
    it('shows Shadipinyi’s plaque apart from its player’s own', () => {
        const last = actions.find((action) => isPassBid(action) && action.metadata?.playOrder)
        if (!isPassBid(last) || !last.metadata) throw new Error('The game has a round of gifts')
        const paid: PassBid = {
            ...last,
            metadata: {
                ...last.metadata,
                payouts: [
                    { playerId: 'amina', cattle: 2 },
                    { playerId: 'amina', cattle: 1, shadipinyiPlaque: true },
                    { playerId: 'shaka', cattle: 0 }
                ]
            }
        }
        const story = actionStory(paid)
        const plaques = story?.details.find(
            ([first]) => first.kind === 'text' && first.text === 'Plaques'
        )
        expect(plaques?.map((part) => part.kind)).toEqual([
            'text',
            'player',
            'cattle',
            'plaque',
            'cattle'
        ])
        expect(story && storyText(story, nameOf)).toContain('Shadipinyi’s plaque 1 cattle')
    })
})

describe('the pieces a step is traced on', () => {
    const squaresOf = (craftsmanId: string) => [`${craftsmanId} a`, `${craftsmanId} b`]

    it('outlines a craftsman placed as one piece', () => {
        const placed = actions.find(isPlaceCraftsman)
        expect(placed && tracedPieces(placed, squaresOf)).toEqual(
            placed && [craftsmanCells(placed.craftsmanType, placed.cell, placed.turned)]
        )
    })

    it('outlines the monument raised, then each craftsman whole and each resource of its ritual', () => {
        const raise = actions.find(isRaiseMonument)
        const traced = raise ? tracedPieces(raise, squaresOf) : []
        expect(traced[0]).toEqual([raise?.cell])
        for (const good of raise?.goods ?? []) {
            expect(traced).toContainEqual([good.resourceCell])
            expect(traced).toContainEqual(squaresOf(good.craftsmanId))
        }
    })
})
