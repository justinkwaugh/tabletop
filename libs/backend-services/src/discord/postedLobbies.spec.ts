import { describe, expect, it } from 'vitest'
import {
    GamePace,
    GameStatus,
    GameVisibility,
    PlayerStatus,
    TitleTag,
    type Game,
    type GameMetadata
} from '@tabletop/common'
import { parseLobbyChannels, PostedLobbies } from './postedLobbies.js'

const eighteenXX = { channelId: 'lobby-1', roleId: 'role-1', tags: [TitleTag.EighteenXX] }
const cubeRails = { channelId: 'cube', tags: [TitleTag.CubeRail, TitleTag.Winsome] }
const general = { channelId: 'general', tags: [TitleTag.General] }
const everyPace = { channelId: 'all', roleId: 'role-all' }
const live = { channelId: 'live', roleId: 'role-live', paces: [GamePace.Live] }
const async = {
    channelId: 'async',
    roleId: 'role-async',
    paces: [GamePace.Fast, GamePace.Brisk, GamePace.Daily, GamePace.Relaxed]
}

function metadata(visibility: GameVisibility, tags?: string[]): GameMetadata {
    return {
        ...(tags ? { tags } : {}),
        name: 'Title',
        designer: 'Designer',
        description: 'A title',
        year: '2026',
        minPlayers: 2,
        maxPlayers: 4,
        defaultPlayerCount: 4,
        version: '1.0.0',
        beta: visibility === GameVisibility.Beta,
        visibility
    }
}

const titles: Record<string, GameMetadata> = {
    '1830': metadata(GameVisibility.Public, [TitleTag.EighteenXX]),
    '1850': metadata(GameVisibility.Beta, [TitleTag.EighteenXX]),
    '18new': metadata(GameVisibility.Alpha, [TitleTag.EighteenXX]),
    sar: metadata(GameVisibility.Public, [TitleTag.CubeRail, TitleTag.Winsome]),
    werks: metadata(GameVisibility.Public, [TitleTag.Winsome]),
    sol: metadata(GameVisibility.Public)
}
const lobbies = new PostedLobbies([eighteenXX, cubeRails, general], (titleId) => titles[titleId])

function openGame(fields: Partial<Game> = {}): Game {
    return {
        id: 'game-1',
        typeId: '1830',
        series: '18xx',
        status: GameStatus.WaitingForPlayers,
        isPublic: true,
        deleted: false,
        ownerId: 'u-1',
        name: 'Rails',
        players: [{ id: 'p-1', isHuman: true, name: 'Player 1', status: PlayerStatus.Open }],
        config: {},
        hotseat: false,
        createdAt: new Date('2026-11-25T12:00:00.000Z'),
        winningPlayerIds: [],
        ...fields
    }
}

describe('PostedLobbies', () => {
    it("finds the channel that takes the game's title tag", () => {
        expect(lobbies.channelsFor(openGame())).toEqual([eighteenXX])
    })

    it('finds a channel taking any of several tags once', () => {
        expect(lobbies.channelsFor(openGame({ typeId: 'sar' }))).toEqual([cubeRails])
        expect(lobbies.channelsFor(openGame({ typeId: 'werks' }))).toEqual([cubeRails])
    })

    it('lists a title released before tags as General', () => {
        expect(lobbies.channelsFor(openGame({ typeId: 'sol' }))).toEqual([general])
    })

    it('lists every title in a channel without tags, beside its tag channels', () => {
        const everyTitle = { channelId: 'live', paces: [GamePace.Live] }
        const withLive = new PostedLobbies([eighteenXX, everyTitle], (titleId) => titles[titleId])

        expect(withLive.channelsFor(openGame({ paceMinutes: 15 }))).toEqual([
            eighteenXX,
            everyTitle
        ])
        expect(withLive.channelsFor(openGame({ typeId: 'sol', paceMinutes: 15 }))).toEqual([
            everyTitle
        ])
    })

    it.each([
        ['live', 15, [everyPace, live]],
        ['fast', 60, [everyPace, async]],
        ['daily', 24 * 60, [everyPace, async]],
        ['with no pace set (daily)', undefined, [everyPace, async]]
    ])("finds each of the lobby's channels that lists a %s game", (_, paceMinutes, expected) => {
        const byPace = new PostedLobbies([everyPace, live, async], (titleId) => titles[titleId])

        expect(byPace.channelsFor(openGame({ paceMinutes }))).toEqual(expected)
    })

    it.each([
        ['started', { status: GameStatus.Started }],
        ['with its seats filled', { status: GameStatus.WaitingToStart }],
        ['unlisted', { unlisted: true as const }],
        ['invite-only', { isPublic: false }],
        ['deleted', { deleted: true }],
        ['of a title no channel takes', { typeId: 'hex' }],
        ['of a Beta title', { typeId: '1850' }],
        ['of an Alpha title', { typeId: '18new' }],
        ['of a title not loaded', { typeId: 'unknown' }]
    ])('has none for a game %s', (_, fields) => {
        expect(lobbies.channelsFor(openGame(fields))).toEqual([])
    })

    it('has none without a game', () => {
        expect(lobbies.channelsFor(undefined)).toEqual([])
    })

    it('tells which titles some channel lists', () => {
        const eighteenXXOnly = new PostedLobbies([eighteenXX], (titleId) => titles[titleId])

        expect(eighteenXXOnly.listsTitle('1830')).toBe(true)
        expect(eighteenXXOnly.listsTitle('sol')).toBe(false)
        expect(eighteenXXOnly.listsTitle('1850')).toBe(false)
    })
})

describe('parseLobbyChannels', () => {
    it('reads the channels with their tags and paces', () => {
        const channels = [eighteenXX, cubeRails, live, async]
        expect(parseLobbyChannels(JSON.stringify(channels))).toEqual(channels)
    })

    it('refuses an unknown pace', () => {
        const json = JSON.stringify([{ channelId: 'c', paces: ['slow'] }])
        expect(() => parseLobbyChannels(json)).toThrow()
    })

    it('refuses an unknown tag', () => {
        const json = JSON.stringify([{ channelId: 'c', tags: ['cuberail'] }])
        expect(() => parseLobbyChannels(json)).toThrow()
    })

    it('refuses an empty tag list', () => {
        expect(() => parseLobbyChannels(JSON.stringify([{ channelId: 'c', tags: [] }]))).toThrow()
    })

    it('refuses a channel listed twice', () => {
        const json = JSON.stringify([eighteenXX, { ...general, channelId: eighteenXX.channelId }])
        expect(() => parseLobbyChannels(json)).toThrow(/only once/)
    })

    it('refuses the older setting by Series', () => {
        expect(() => parseLobbyChannels(JSON.stringify({ '18xx': eighteenXX }))).toThrow()
    })

    it('has none when unset', () => {
        expect(parseLobbyChannels(undefined)).toEqual([])
    })

    it('refuses an entry without a channel', () => {
        expect(() => parseLobbyChannels(JSON.stringify([{ roleId: 'r' }]))).toThrow()
    })
})
