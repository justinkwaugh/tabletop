import {
    BaseError,
    assertExists,
    canHoldAuthenticatedSession,
    type Game,
    type GameDefinition,
    type User
} from '@tabletop/common'
import type { AdminMessageGame } from '@tabletop/email'
import { emailRecipient, type EmailService } from '../email/emailService.js'
import { GameNotFoundError, UserIsNotAllowedPlayerError } from '../games/errors.js'
import { NotFoundError } from '../persistence/stores/errors.js'
import type { UserService } from '../users/userService.js'

type MessageGames = {
    getGame(query: {
        gameId: string
    }): Promise<Pick<Game, 'id' | 'name' | 'typeId' | 'players'> | undefined>
    getTitle(
        titleId: string
    ): { info: { metadata: Pick<GameDefinition['info']['metadata'], 'name'> } } | undefined
}

export class UserNotEmailableError extends BaseError {
    constructor({ userId }: { userId: string }) {
        super({
            name: 'UserNotEmailableError',
            message: 'This account is not active or has no email address',
            metadata: { userId }
        })
    }
}

export type AdministratorMessage = {
    userId: string
    message: string
    gameId?: string
}

// A one-to-one service message, so it ignores the player's switch for game emails.
export class AdministratorMessages {
    constructor(
        private readonly games: MessageGames,
        private readonly users: Pick<UserService, 'getUser'>,
        private readonly email: Pick<EmailService, 'sendAdminMessageEmail'>,
        private readonly frontendHost: string
    ) {}

    async send({ userId, message, gameId }: AdministratorMessage): Promise<void> {
        const user = await this.users.getUser(userId)
        if (!user) throw new NotFoundError({ type: 'User', id: userId })
        if (!user.email || !canHoldAuthenticatedSession(user)) {
            throw new UserNotEmailableError({ userId })
        }
        await this.email.sendAdminMessageEmail({
            message,
            ...(gameId ? { game: await this.messageGame(gameId, user) } : {}),
            siteUrl: this.frontendHost,
            to: emailRecipient(user.email, user)
        })
    }

    private async messageGame(gameId: string, user: User): Promise<AdminMessageGame> {
        const game = await this.games.getGame({ gameId })
        if (!game) throw new GameNotFoundError({ id: gameId })
        if (!game.players.some((player) => player.userId === user.id)) {
            throw new UserIsNotAllowedPlayerError({ user, gameId })
        }
        const definition = this.games.getTitle(game.typeId)
        assertExists(definition, `Title ${game.typeId} is not loaded`)
        return {
            title: definition.info.metadata.name,
            gameName: game.name,
            url: `${this.frontendHost}/game/${game.id}`
        }
    }
}
