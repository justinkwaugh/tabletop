import {
    assertExists,
    findPlayerForUserId,
    GameCategory,
    GameResult,
    GameStatus,
    type Game,
    type GameMetadata,
    type User
} from '@tabletop/common'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import { recordedFinalScores } from './gameScores.js'

// A Game's ID opens the Game and its chat, so BG Stats gets a stable stand-in it can match
// a re-exported play by, not the ID itself.
export function bgStatsPlayId(gameId: string): string {
    return bytesToHex(sha256(utf8ToBytes(`bgstats:${gameId}`))).slice(0, 32)
}

function finishingRank(
    playerId: string,
    game: Game,
    scores: NonNullable<Game['finalScores']>
): number {
    if (game.winningPlayerIds.includes(playerId)) {
        return 1
    }
    return (
        1 +
        game.players.filter(
            (other) =>
                game.winningPlayerIds.includes(other.id) || scores[other.id] > scores[playerId]
        ).length
    )
}

// BG Stats reads playDate as the player's wall-clock time, with no zone of its own.
function playDateIn(timeZone: string, time: Date): string {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    }).formatToParts(time)
    const part = (type: Intl.DateTimeFormatPartTypes) => {
        const value = parts.find((candidate) => candidate.type === type)?.value
        assertExists(value, `Formatted date has no ${type}`)
        return value
    }
    return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}:${part('second')}`
}

export function bgStatsPlayUrl(
    game: Game,
    metadata: GameMetadata | undefined,
    user: User | undefined,
    timeZone: string
): string | undefined {
    if (
        !user?.preferences?.bgStatsEnabled ||
        !metadata ||
        game.deleted ||
        game.hotseat ||
        game.status !== GameStatus.Finished ||
        (game.result !== GameResult.Win && game.result !== GameResult.Draw) ||
        game.category === GameCategory.Exploration ||
        !findPlayerForUserId(game, user.id)
    ) {
        return undefined
    }

    assertExists(game.finishedAt, 'Finished games require a completion timestamp')
    const scores = recordedFinalScores(game, metadata)
    // BG Stats for Android rejects a play missing noPoints, highestWins, winner or startPlayer.
    const play = {
        sourceName: 'BoardTogether',
        sourcePlayId: bgStatsPlayId(game.id),
        playDate: playDateIn(timeZone, new Date(game.finishedAt)),
        location: 'BoardTogether',
        game: {
            name: metadata.name,
            sourceGameId: game.typeId,
            bggId: metadata.bggId,
            noPoints: metadata.hasScores === false,
            highestWins: true
        },
        players: game.players.map((player) => ({
            name: player.name,
            sourcePlayerId: player.userId ? `user:${player.userId}` : `player:${player.id}`,
            score: scores?.[player.id],
            rank: scores && finishingRank(player.id, game, scores),
            winner: game.winningPlayerIds.includes(player.id),
            // Hosted Games don't record a reliable start player.
            startPlayer: false
        }))
    }

    return `https://app.bgstatsapp.com/createPlay.html?data=${encodeURIComponent(JSON.stringify(play))}`
}
