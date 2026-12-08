import {
    canDiscoverTitle,
    gamePaceOf,
    GamePace,
    isListedOpenGame,
    tagsOfTitle,
    TitleTag,
    type Game,
    type GameMetadata
} from '@tabletop/common'
import { Type, type Static } from 'typebox'
import { Compile } from 'typebox/compile'

export const LobbyChannel = Type.Object({
    channelId: Type.String({ minLength: 1 }),
    roleId: Type.Optional(Type.String({ minLength: 1 })),
    tags: Type.Optional(Type.Array(Type.Enum(TitleTag), { minItems: 1 })),
    /** The paces of the games this channel lists; every pace when left out. */
    paces: Type.Optional(Type.Array(Type.Enum(GamePace), { minItems: 1 }))
})
export type LobbyChannel = Static<typeof LobbyChannel>

export const LobbyChannels = Type.Array(LobbyChannel)
export type LobbyChannels = Static<typeof LobbyChannels>

const LobbyChannelsValidator = Compile(LobbyChannels)

export function parseLobbyChannels(json: string | undefined): LobbyChannels {
    const channels = json ? LobbyChannelsValidator.Parse(JSON.parse(json)) : []
    const channelIds = new Set(channels.map(({ channelId }) => channelId))
    if (channelIds.size !== channels.length) {
        throw new Error('Each Discord lobby channel may be listed only once')
    }
    return channels
}

/** The Discord channels that list open games, and which games anyone may see there. */
export class PostedLobbies {
    constructor(
        private readonly channels: LobbyChannels,
        private readonly titleMetadata: (titleId: string) => GameMetadata | undefined
    ) {}

    listsTitle(titleId: string): boolean {
        const tags = this.discoverableTags(titleId)
        return tags !== undefined && this.channels.some((channel) => this.lists(channel, tags))
    }

    /** The channels that list the game, none once it leaves the lobby. */
    channelsFor(game: Game | undefined): LobbyChannel[] {
        if (!game || game.deleted || !isListedOpenGame(game)) return []
        const tags = this.discoverableTags(game.typeId)
        if (tags === undefined) return []
        const { pace } = gamePaceOf(game)
        return this.channels.filter(
            (channel) =>
                this.lists(channel, tags) &&
                (channel.paces === undefined || channel.paces.includes(pace))
        )
    }

    private lists(channel: LobbyChannel, titleTags: readonly string[]): boolean {
        return channel.tags === undefined || channel.tags.some((tag) => titleTags.includes(tag))
    }

    // Alpha and Beta titles stay off Discord, as they stay off a regular player's lobby.
    private discoverableTags(titleId: string): readonly string[] | undefined {
        const metadata = this.titleMetadata(titleId)
        if (metadata === undefined || !canDiscoverTitle(metadata, [])) return undefined
        return tagsOfTitle(metadata)
    }
}
