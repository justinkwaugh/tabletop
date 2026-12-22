import * as Type from 'typebox'
import { GameMetadata } from './gameMetadata.js'
import { GameConfigOptions } from '../model/gameConfig.js'

export enum GameClientCapability {
    CalledGames = 'calledGames',
    Replay = 'replay'
}

export const GameCatalogEntry = Type.Object({
    id: Type.String({ minLength: 1 }),
    metadata: GameMetadata,
    thumbnailUrl: Type.String({ minLength: 1 }),
    clientCapabilities: Type.Optional(Type.Array(Type.String())),
    configOptions: Type.Optional(GameConfigOptions)
})
export type GameCatalogEntry = Type.Static<typeof GameCatalogEntry>
