import * as Type from 'typebox'
import { assertExists } from '@tabletop/common'
import { Genre, Good, type Item, type SomeStock } from './goods.js'
import type { Side } from './hexes.js'

export type TileId = Type.Static<typeof TileId>
export const TileId = Type.String()

export enum Role {
    Golf = 'golf',
    Reviewer = 'reviewer',
    Agent = 'agent'
}

export interface Recipe {
    inputs: SomeStock
    output: Item
}

export interface TileDefinition {
    id: TileId
    face: string
    name: string
    supply?: { good: Good; amount: number }
    recipe?: Recipe
    role?: Role
    // Sides with an invitation, as printed. Only party tiles have the list, which may be empty.
    invitations?: readonly Side[]
}

type Face = Omit<TileDefinition, 'id'> & { copies: number }

const FACES: readonly Face[] = [
    { face: 'people-1', name: 'Crowd', supply: { good: Good.People, amount: 1 }, copies: 2 },
    { face: 'people-2', name: 'Big crowd', supply: { good: Good.People, amount: 2 }, copies: 1 },
    { face: 'chip-1', name: 'Chip factory', supply: { good: Good.Chip, amount: 1 }, copies: 4 },
    {
        face: 'chip-2',
        name: 'Big chip factory',
        supply: { good: Good.Chip, amount: 2 },
        copies: 1
    },
    { face: 'beer-1', name: 'Brewery', supply: { good: Good.Beer, amount: 1 }, copies: 2 },
    { face: 'beer-2', name: 'Big brewery', supply: { good: Good.Beer, amount: 2 }, copies: 1 },
    {
        face: 'computer',
        name: 'Computer factory',
        recipe: { inputs: { chip: 1 }, output: Good.Computer },
        copies: 3
    },
    {
        face: 'script',
        name: 'Scriptwriter',
        recipe: { inputs: { computer: 1, beer: 1 }, output: Good.Script },
        copies: 2
    },
    {
        face: 'special-effects',
        name: 'Special effects studio',
        recipe: { inputs: { computer: 2 }, output: Good.Effects },
        copies: 2
    },
    {
        face: 'star',
        name: 'Casting agency',
        recipe: { inputs: { people: 2 }, output: Good.Star },
        copies: 2
    },
    {
        face: 'studio-action',
        name: 'Action movie studio',
        recipe: { inputs: { star: 1, effects: 1 }, output: Genre.Action },
        copies: 1
    },
    {
        face: 'studio-girlie',
        name: 'Girlie movie studio',
        recipe: { inputs: { script: 1, star: 1 }, output: Genre.Girlie },
        copies: 1
    },
    {
        face: 'studio-scifi',
        name: 'Sci-fi movie studio',
        recipe: { inputs: { script: 1, effects: 1 }, output: Genre.SciFi },
        copies: 1
    },
    { face: 'golf-left', name: 'Golf club', role: Role.Golf, copies: 1 },
    { face: 'golf-right', name: 'Golf club', role: Role.Golf, copies: 1 },
    { face: 'contract', name: 'Reviewer', role: Role.Reviewer, copies: 1 },
    { face: 'for-sale', name: 'Real estate agent', role: Role.Agent, copies: 2 },
    {
        face: 'party-people',
        name: 'Party with a crowd',
        supply: { good: Good.People, amount: 1 },
        invitations: [],
        copies: 1
    },
    {
        face: 'party-chip',
        name: 'Party with chips',
        supply: { good: Good.Chip, amount: 1 },
        invitations: [],
        copies: 1
    },
    {
        face: 'party-beer',
        name: 'Party with beer',
        supply: { good: Good.Beer, amount: 1 },
        invitations: [],
        copies: 1
    },
    { face: 'party-0-invites', name: 'Party', invitations: [], copies: 2 },
    { face: 'party-1-invite-a', name: 'Party', invitations: [2], copies: 1 },
    { face: 'party-1-invite-b', name: 'Party', invitations: [4], copies: 1 },
    { face: 'party-2-invites-a', name: 'Party', invitations: [2, 4], copies: 1 },
    { face: 'party-2-invites-b', name: 'Party', invitations: [0, 3], copies: 1 },
    { face: 'party-2-invites-c', name: 'Party', invitations: [1, 4], copies: 1 },
    { face: 'party-2-invites-d', name: 'Party', invitations: [2, 3], copies: 1 },
    { face: 'party-2-invites-e', name: 'Party', invitations: [2, 4], copies: 1 },
    { face: 'party-2-invites-f', name: 'Party', invitations: [2, 3], copies: 1 }
]

export const TILES: readonly TileDefinition[] = FACES.flatMap(({ copies, ...face }) =>
    Array.from({ length: copies }, (_, copy) => ({ ...face, id: `${face.face}.${copy + 1}` }))
)

const TILES_BY_ID = new Map(TILES.map((tile) => [tile.id, tile]))

export function tileDefinition(tileId: TileId): TileDefinition {
    const tile = TILES_BY_ID.get(tileId)
    assertExists(tile, `No tile ${tileId}`)
    return tile
}

export function isParty(tile: TileDefinition): boolean {
    return tile.invitations !== undefined
}

export function hasPhone(tile: TileDefinition): boolean {
    return tile.role === Role.Reviewer || tile.role === Role.Agent
}

// One of each goes back in the box with two or three players (rulebook, page 32).
const FOUR_PLAYER_TILES: readonly TileId[] = [
    'chip-1.4',
    'for-sale.2',
    'golf-right.1',
    'script.2',
    'computer.3',
    'star.2',
    'special-effects.2'
]

export function tilesInPlay(playerCount: number): readonly TileDefinition[] {
    return playerCount >= 4 ? TILES : TILES.filter(({ id }) => !FOUR_PLAYER_TILES.includes(id))
}
