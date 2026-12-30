import { GameStatus, type Game } from './game.js'
import { PlayerStatus, type Player } from './player.js'

export function normalizePlayerCounts(counts: readonly number[]): number[] | undefined {
    const distinct = [...new Set(counts)].sort((a, b) => a - b)
    return distinct.length > 1 ? distinct : undefined
}

export function listedPlayerCounts(game: Pick<Game, 'players' | 'playerCounts'>): number[] {
    return game.playerCounts ?? [game.players.length]
}

export function isSoloGame(game: Pick<Game, 'players'>): boolean {
    return game.players.length === 1
}

export function playersWaitForEachOther(game: Pick<Game, 'hotseat' | 'players'>): boolean {
    return !game.hotseat && !isSoloGame(game)
}

export function joinedPlayers(game: Pick<Game, 'players'>): Player[] {
    return game.players.filter((player) => player.status === PlayerStatus.Joined)
}

export function joinedSeats(game: Pick<Game, 'players'>): number {
    return joinedPlayers(game).length
}

export function everySeatJoined(game: Pick<Game, 'players'>): boolean {
    return joinedSeats(game) === game.players.length
}

export function isReadyToStart(game: Pick<Game, 'status' | 'players'>): boolean {
    return (
        game.status === GameStatus.WaitingToStart ||
        (game.status === GameStatus.WaitingForPlayers && everySeatJoined(game))
    )
}

export function reachedSmallestPlayerCount(game: Pick<Game, 'players' | 'playerCounts'>): boolean {
    return game.playerCounts !== undefined && joinedSeats(game) >= game.playerCounts[0]
}

export function fewestForEarlyStart(playerCounts: readonly number[], minPlayers: number): number {
    return playerCounts.includes(1) ? 1 : Math.max(2, minPlayers)
}

export function ownerMayStartEarly(
    game: Pick<Game, 'status' | 'players' | 'playerCounts'>,
    minPlayers: number
): boolean {
    return (
        game.status === GameStatus.WaitingForPlayers &&
        game.playerCounts !== undefined &&
        joinedSeats(game) >= fewestForEarlyStart(game.playerCounts, minPlayers)
    )
}

export function playerCountsText(counts: readonly number[], locale: string): string {
    const parts: string[] = []
    let runStart = 0
    for (let index = 1; index <= counts.length; index++) {
        if (index < counts.length && counts[index] === counts[index - 1] + 1) continue
        const run = counts.slice(runStart, index)
        if (run.length > 2) parts.push(`${run[0]}–${run[run.length - 1]}`)
        else parts.push(...run.map(String))
        runStart = index
    }
    return new Intl.ListFormat(locale, { type: 'disjunction' }).format(parts)
}
