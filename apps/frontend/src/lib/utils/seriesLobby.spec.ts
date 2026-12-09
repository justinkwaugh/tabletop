import { describe, expect, it } from 'vitest'
import * as Value from 'typebox/value'
import {
    GameCatalogEntry,
    GamePace,
    GameStatus,
    PlayerStatus,
    PlayerVoteKind,
    type Game,
    type Player,
    type UndoVote
} from '@tabletop/common'
import {
    filterSeriesGames,
    gameMatchesFilter,
    lobbyFilterOf,
    lobbyEntry,
    optionsSummary,
    panelPlayers,
    parseSeriesFilter,
    pickerSeries,
    pickerTitles,
    seatChoices,
    seatDots,
    seriesFilterSearch,
    selectedTitleIds,
    seriesPageView,
    shortTitleName,
    titleGameCounts,
    toggleSeries,
    toggleTitle,
    widenFilterToShow,
    winnerText
} from './seriesLobby'

const SERIES_TITLES = ['1830', '1846', '1889']

function seat(index: number, fields: Partial<Player> = {}): Player {
    return {
        id: `p${index}`,
        name: `Player ${index}`,
        status: PlayerStatus.Joined,
        isHuman: true,
        userId: `u${index}`,
        ...fields
    }
}

function game(id: string, typeId: string, fields: Partial<Game> = {}): Game {
    return {
        id,
        name: id,
        typeId,
        ownerId: 'u0',
        status: GameStatus.Started,
        isPublic: true,
        deleted: false,
        hotseat: false,
        config: {},
        createdAt: new Date('2026-11-01'),
        activePlayerIds: ['p1'],
        winningPlayerIds: [],
        players: [seat(0), seat(1), seat(2)],
        ...fields
    }
}

function entry(id: string, name: string): GameCatalogEntry {
    const created = Value.Create(GameCatalogEntry)
    return { ...created, id, metadata: { ...created.metadata, name } }
}

describe('series filter in the address', () => {
    it('reads the view, the known titles and the player count', () => {
        const filter = parseSeriesFilter(
            new URLSearchParams('view=lobby&titles=1846,fresh-fish,1830&players=4&pace=fast'),
            SERIES_TITLES
        )
        expect(filter).toEqual({
            view: 'lobby',
            titleIds: ['1846', '1830'],
            seriesIds: [],
            seats: 4,
            pace: GamePace.Fast
        })
    })

    it('falls back to the title shelf and every title', () => {
        expect(
            parseSeriesFilter(
                new URLSearchParams('view=other&players=x&pace=relaxed'),
                SERIES_TITLES
            )
        ).toEqual({
            view: 'titles',
            titleIds: [],
            seriesIds: [],
            seats: undefined,
            pace: undefined
        })
    })

    it('writes only what differs from the shelf', () => {
        expect(seriesFilterSearch({ view: 'titles', titleIds: [], seriesIds: [] })).toBe('?')
        expect(
            seriesFilterSearch({
                view: 'finished',
                titleIds: ['1830', '1889'],
                seriesIds: [],
                seats: 3
            })
        ).toBe('?view=finished&titles=1830%2C1889&players=3')
        expect(
            seriesFilterSearch({ view: 'lobby', titleIds: [], seriesIds: [], pace: GamePace.Brisk })
        ).toBe('?view=lobby&pace=brisk')
    })
})

describe('site filter in the address', () => {
    it('reads the known series beside the known titles', () => {
        const filter = parseSeriesFilter(
            new URLSearchParams('view=lobby&series=18xx,unknown&titles=sol,1830'),
            ['sol', '1830'],
            ['18xx', 'gipf-project']
        )
        expect(filter.seriesIds).toEqual(['18xx'])
        expect(filter.titleIds).toEqual(['sol', '1830'])
    })

    it('writes the picked series', () => {
        expect(seriesFilterSearch({ view: 'lobby', titleIds: ['sol'], seriesIds: ['18xx'] })).toBe(
            '?view=lobby&series=18xx&titles=sol'
        )
    })
})

describe('series page view', () => {
    const lobbyFilter = { view: 'lobby' as const, titleIds: [], seriesIds: [] }

    it('shows a series with a lobby in tabs to someone signed in, on the view asked for', () => {
        expect(seriesPageView({ hasLobby: true }, true, lobbyFilter)).toEqual({
            tabbed: true,
            view: 'lobby'
        })
    })

    it('shows only the titles, without tabs, to someone signed out', () => {
        expect(seriesPageView({ hasLobby: true }, false, lobbyFilter)).toEqual({
            tabbed: false,
            view: 'titles'
        })
    })

    it('shows only the titles of a series without a lobby, even when its lobby is asked for', () => {
        expect(seriesPageView({ hasLobby: false }, true, lobbyFilter)).toEqual({
            tabbed: false,
            view: 'titles'
        })
    })
})

describe('series titles', () => {
    it('shortens a title to the part before its subtitle', () => {
        expect(shortTitleName(entry('1830', '1830: Railways & Robber Barons').metadata)).toBe(
            '1830'
        )
        expect(shortTitleName(entry('top', 'The Old Prince 1871').metadata)).toBe(
            'The Old Prince 1871'
        )
    })

    it('counts open tables and games in progress per title', () => {
        const counts = titleGameCounts([game('o1', '1830'), game('o2', '1830')], {
            '1830': 1,
            '1846': 1
        })
        expect(counts.get('1830')).toEqual({ open: 2, inProgress: 1 })
        expect(counts.get('1846')).toEqual({ open: 0, inProgress: 1 })
        expect(counts.has('1889')).toBe(false)
    })

    it('lists titles with games first, by open tables, and matches the search', () => {
        const entries = [
            entry('1830', '1830: Railways & Robber Barons'),
            entry('1846', '1846: The Race for the Midwest'),
            entry('1889', 'Shikoku 1889')
        ]
        const counts = titleGameCounts([game('o1', '1846')], { '1830': 1 })
        const all = pickerTitles(entries, counts, '')
        expect(all.active.map(({ entry }) => entry.id)).toEqual(['1846', '1830'])
        expect(all.quiet.map(({ entry }) => entry.id)).toEqual(['1889'])
        const searched = pickerTitles(entries, counts, ' shikoku ')
        expect(searched.active).toEqual([])
        expect(searched.quiet.map(({ entry }) => entry.id)).toEqual(['1889'])
    })
})

describe('series games', () => {
    const games = [
        game('a', '1830'),
        game('b', '1846', { players: [seat(0), seat(1), seat(2), seat(3)] }),
        game('c', '1889')
    ]

    it('keeps the picked titles and player count', () => {
        const ids = (filtered: Game[]) => filtered.map(({ id }) => id)
        expect(
            ids(filterSeriesGames(games, { view: 'lobby', titleIds: [], seriesIds: [] }))
        ).toEqual(['a', 'b', 'c'])
        expect(
            ids(
                filterSeriesGames(games, {
                    view: 'lobby',
                    titleIds: ['1846', '1889'],
                    seriesIds: []
                })
            )
        ).toEqual(['b', 'c'])
        expect(
            ids(filterSeriesGames(games, { view: 'lobby', titleIds: [], seriesIds: [], seats: 4 }))
        ).toEqual(['b'])
    })

    it('keeps games at the chosen pace or faster, reading no pace as Daily', () => {
        const paced = [
            game('live', '1830', { paceMinutes: 15 }),
            game('fast', '1830', { paceMinutes: 60 }),
            game('daily', '1830'),
            game('relaxed', '1830', { paceMinutes: 3 * 24 * 60 })
        ]
        const ids = (pace: GamePace, view: 'lobby' | 'finished' = 'lobby') =>
            filterSeriesGames(paced, { view, titleIds: [], seriesIds: [], pace }).map(
                ({ id }) => id
            )
        expect(ids(GamePace.Daily)).toEqual(['live', 'fast', 'daily'])
        expect(ids(GamePace.Fast)).toEqual(['live', 'fast'])
        expect(ids(GamePace.Live)).toEqual(['live'])
        expect(ids(GamePace.Live, 'finished')).toHaveLength(4)
    })

    it('widens a filter that would hide a new game', () => {
        const created = game('n', '1846', { players: [seat(0), seat(1), seat(2), seat(3)] })
        const hiding = {
            view: 'lobby' as const,
            titleIds: ['1830'],
            seriesIds: [],
            seats: 3,
            pace: GamePace.Live
        }
        expect(gameMatchesFilter(created, hiding)).toBe(false)
        const widened = widenFilterToShow(hiding, created)
        expect(widened).toEqual({
            view: 'lobby',
            titleIds: ['1830', '1846'],
            seriesIds: [],
            seats: undefined,
            pace: undefined
        })
        expect(gameMatchesFilter(created, widened)).toBe(true)
        expect(
            gameMatchesFilter(created, { view: 'lobby', titleIds: [], seriesIds: [], seats: 4 })
        ).toBe(true)
    })

    it('offers the player counts the games have', () => {
        expect(seatChoices(games)).toEqual([3, 4])
    })

    it('matches and offers every listed player count', () => {
        const listed = game('l', '1846', {
            players: [seat(0), seat(1), seat(2), seat(3), seat(4)],
            playerCounts: [3, 5]
        })
        expect(seatChoices([listed])).toEqual([3, 5])
        expect(
            gameMatchesFilter(listed, { view: 'lobby', titleIds: [], seriesIds: [], seats: 3 })
        ).toBe(true)
        expect(
            gameMatchesFilter(listed, { view: 'lobby', titleIds: [], seriesIds: [], seats: 4 })
        ).toBe(false)
    })
})

describe('lobby filter for the server', () => {
    it('sends pace only for the lobby and leaves out what is not chosen', () => {
        const filter = {
            titleIds: ['sol'],
            seriesIds: ['18xx'],
            seats: 3,
            pace: GamePace.Fast
        }
        expect(lobbyFilterOf({ view: 'lobby', ...filter })).toEqual(filter)
        expect(lobbyFilterOf({ view: 'finished', ...filter })).toEqual({
            titleIds: ['sol'],
            seriesIds: ['18xx'],
            seats: 3
        })
        expect(lobbyFilterOf({ view: 'lobby', titleIds: [], seriesIds: [] })).toEqual({
            titleIds: [],
            seriesIds: []
        })
    })
})

describe('series in the title picker', () => {
    const eighteen = {
        series: { id: '18xx', name: '18xx', description: () => '', hasLobby: true },
        titles: [entry('1830', '1830'), entry('1889', 'Shikoku 1889')]
    }
    const games = [game('a', '1830', { series: '18xx' }), game('b', 'sol'), game('c', 'bus')]

    it('keeps every game of a picked series, beside the titles picked one by one', () => {
        const ids = (filtered: Game[]) => filtered.map(({ id }) => id)
        expect(
            ids(filterSeriesGames(games, { view: 'lobby', titleIds: [], seriesIds: ['18xx'] }))
        ).toEqual(['a'])
        expect(
            ids(filterSeriesGames(games, { view: 'lobby', titleIds: ['sol'], seriesIds: ['18xx'] }))
        ).toEqual(['a', 'b'])
    })

    it('counts the games of a series and matches its name', () => {
        const counts = titleGameCounts([game('o1', '1830')], { '1889': 1, sol: 1 })
        expect(pickerSeries([eighteen], counts, '').map(({ counts }) => counts)).toEqual([
            { open: 1, inProgress: 1 }
        ])
        expect(pickerSeries([eighteen], counts, 'gipf')).toEqual([])
    })

    it('covers the titles of a picked series and drops them as single picks', () => {
        const picked = toggleSeries({ titleIds: ['1830', 'sol'], seriesIds: [] }, eighteen)
        expect(picked).toEqual({ titleIds: ['sol'], seriesIds: ['18xx'] })
        expect([...selectedTitleIds(picked, [eighteen])].sort()).toEqual(['1830', '1889', 'sol'])
        expect(toggleSeries(picked, eighteen)).toEqual({ titleIds: ['sol'], seriesIds: [] })
        expect(toggleTitle(picked, 'bus')).toEqual({
            titleIds: ['sol', 'bus'],
            seriesIds: ['18xx']
        })
    })
})

describe('seat dots', () => {
    it('fills taken seats first and marks the seat ending each listed count', () => {
        const open = { status: PlayerStatus.Open, userId: undefined, name: '' }
        const listed = game('l', '1846', {
            status: GameStatus.WaitingForPlayers,
            players: [seat(0), seat(1, open), seat(2, open), seat(3), seat(4)],
            playerCounts: [3, 5]
        })
        expect(seatDots(listed)).toEqual([
            { taken: true, endsListedCount: false },
            { taken: true, endsListedCount: false },
            { taken: true, endsListedCount: true },
            { taken: false, endsListedCount: false },
            { taken: false, endsListedCount: true }
        ])
    })
})

describe('lobby entry', () => {
    const open = (players: Player[]) =>
        game('o', '1830', { status: GameStatus.WaitingForPlayers, players })

    it('offers to join a table with a free or reserved seat, or shows it joined or full', () => {
        const seats = [seat(0), seat(1, { status: PlayerStatus.Open, userId: undefined })]
        expect(lobbyEntry(open(seats), 'u5')).toBe('join')
        expect(lobbyEntry(open(seats), 'u0')).toBe('joined')
        const reserved = open([seat(0), seat(5, { status: PlayerStatus.Reserved })])
        expect(lobbyEntry(reserved, 'u5')).toBe('join')
        expect(lobbyEntry(reserved, 'u6')).toBe('full')
    })

    it('enters, watches or shows the turn of a game in progress', () => {
        expect(lobbyEntry(game('a', '1830'), 'u1')).toBe('yourTurn')
        expect(lobbyEntry(game('a', '1830'), 'u2')).toBe('enter')
        expect(lobbyEntry(game('a', '1830'), 'u9')).toBe('watch')
    })

    it('asks for an answer to an undo request before the turn', () => {
        const vote: UndoVote = {
            id: 'v',
            kind: PlayerVoteKind.Undo,
            initiatorPlayerId: 'p0',
            targetActionId: 'a',
            targetActionIndex: 0,
            approvingPlayerIds: ['p0']
        }
        expect(lobbyEntry(game('a', '1830', { vote }), 'u1')).toBe('answerRequest')
        expect(lobbyEntry(game('a', '1830', { vote }), 'u2')).toBe('answerRequest')
        expect(lobbyEntry(game('a', '1830', { vote }), 'u0')).toBe('enter')
    })

    it('revisits a finished game', () => {
        expect(lobbyEntry(game('f', '1830', { status: GameStatus.Finished }), 'u1')).toBe('revisit')
    })
})

describe('game summary', () => {
    it('names the winners, or says there was none', () => {
        expect(winnerText(game('f', '1830', { winningPlayerIds: ['p1', 'p2'] }))).toBe(
            'Player 1, Player 2'
        )
        expect(winnerText(game('f', '1830'))).toBe('No winner')
    })
})

describe('row options', () => {
    const flag = (name: string) => ({ name, value: 'Yes', enabledFlag: true })
    it('says Standard, names a single option and counts several', () => {
        expect(optionsSummary([])).toBe('Standard')
        expect(optionsSummary([flag('Extra 6-train')])).toBe('Extra 6-train')
        expect(optionsSummary([{ name: 'Map', value: 'East', enabledFlag: false }])).toBe(
            'Map: East'
        )
        expect(optionsSummary([{ name: 'Mode', value: 'Yes', enabledFlag: false }])).toBe(
            'Mode: Yes'
        )
        expect(optionsSummary([flag('Extra 6-train'), flag('No mergers')])).toBe('2 options')
    })
})

describe('panel players', () => {
    const waiting = game('w', '1830', {
        status: GameStatus.WaitingForPlayers,
        activePlayerIds: [],
        players: [
            seat(1),
            seat(2, { status: PlayerStatus.Open, name: undefined, userId: undefined }),
            seat(3, { status: PlayerStatus.Reserved }),
            seat(0)
        ]
    })

    it('lists the host first and gives each seat its status before the start', () => {
        expect(panelPlayers(waiting, undefined).map(({ name, note }) => [name, note])).toEqual([
            ['Player 0', 'host'],
            ['Player 1', 'joined'],
            ['Player 3', 'invited'],
            ['', 'open']
        ])
    })

    it('marks only the host, and the player to move, during play', () => {
        expect(panelPlayers(game('s', '1830'), undefined)).toEqual([
            { id: 'p0', name: 'Player 0', note: 'host', highlight: undefined },
            { id: 'p1', name: 'Player 1', note: '', highlight: 'active' },
            { id: 'p2', name: 'Player 2', note: '', highlight: undefined }
        ])
    })

    it('shows recorded scores and the winner once finished', () => {
        const finished = game('f', '1830', {
            status: GameStatus.Finished,
            activePlayerIds: [],
            winningPlayerIds: ['p2']
        })
        expect(panelPlayers(finished, { p0: 40, p2: 70 })).toEqual([
            { id: 'p0', name: 'Player 0', note: '40', highlight: undefined },
            { id: 'p1', name: 'Player 1', note: '—', highlight: undefined },
            { id: 'p2', name: 'Player 2', note: '70', highlight: 'winner' }
        ])
        expect(panelPlayers(finished, undefined).map(({ note }) => note)).toEqual(['', '', ''])
    })
})
