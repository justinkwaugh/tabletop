import {
    findPlayerForUserId,
    GameStatus,
    joinedSeats,
    PlayerStatus,
    type Game
} from '@tabletop/common'
import { isTurnAwaitedByOthers } from './dashboardGames'

export function adminGameSeatNote(game: Game, userId: string): string | undefined {
    const player = findPlayerForUserId(game, userId)
    if (!player) return 'owner, not seated'
    if (player.status === PlayerStatus.Reserved) return 'invited'
    if (player.status === PlayerStatus.Declined) return 'declined'
    if (isTurnAwaitedByOthers(game, userId)) return 'their turn'
    if (game.status === GameStatus.Finished && game.winningPlayerIds.includes(player.id))
        return 'won'
    return undefined
}

export function adminGameSeatsLabel(game: Game): string {
    const seats = game.players.length
    const joined = joinedSeats(game)
    return joined === seats
        ? `${seats} ${seats === 1 ? 'player' : 'players'}`
        : `${joined} of ${seats} seats filled`
}
