import { describe, expect, it, vi } from 'vitest'
import { PlayerStatus, Role, UserStatus, type Game, type User } from '@tabletop/common'
import type { AdminMessageEmail } from '../email/emailService.js'
import { GameNotFoundError, UserIsNotAllowedPlayerError } from '../games/errors.js'
import { NotFoundError } from '../persistence/stores/errors.js'
import { AdministratorMessages, UserNotEmailableError } from './administratorMessages.js'

const leagueGame: Pick<Game, 'id' | 'name' | 'typeId' | 'players'> = {
    id: 'game-1',
    name: 'Autumn League · Table 2',
    typeId: 'freshfish',
    players: [
        { id: 'p1', userId: 'riley', name: 'Riley', isHuman: true, status: PlayerStatus.Joined },
        { id: 'p2', userId: 'sam', name: 'Sam', isHuman: true, status: PlayerStatus.Joined }
    ]
}

const NO_GAME_EMAILS = {
    preventWebNotificationPrompt: false,
    preferredColorsEnabled: false,
    preferredColors: [],
    gameAndCompetitionEmails: false
}

function account(id: string, overrides: Partial<User> = {}): User {
    return {
        id,
        username: id,
        email: `${id}@example.test`,
        status: UserStatus.Active,
        roles: [Role.User],
        externalIds: [],
        seenLocale: 'de',
        ...overrides
    }
}

function setup() {
    const accounts = new Map([
        ['riley', account('riley', { preferences: NO_GAME_EMAILS })],
        ['other', account('other')],
        ['gone', account('gone', { status: UserStatus.Deleted })],
        ['banned', account('banned', { status: UserStatus.Inactive })],
        ['noemail', account('noemail', { email: undefined })]
    ])
    const sendAdminMessageEmail = vi.fn(async (_email: AdminMessageEmail) => undefined)
    const messages = new AdministratorMessages(
        {
            getGame: async ({ gameId }) => (gameId === leagueGame.id ? leagueGame : undefined),
            getTitle: () => ({ info: { metadata: { name: 'Fresh Fish' } } })
        },
        { getUser: async (id: string) => accounts.get(id) },
        { sendAdminMessageEmail },
        'https://example.test'
    )
    return { messages, sendAdminMessageEmail }
}

describe('administrator messages', () => {
    it('emails the account in its language, even with game emails turned off', async () => {
        const { messages, sendAdminMessageEmail } = setup()
        await messages.send({ userId: 'riley', message: 'Hello' })
        expect(sendAdminMessageEmail).toHaveBeenCalledExactlyOnceWith({
            message: 'Hello',
            siteUrl: 'https://example.test',
            to: { email: 'riley@example.test', locale: 'de' }
        })
    })

    it('links a game the account plays in', async () => {
        const { messages, sendAdminMessageEmail } = setup()
        await messages.send({ userId: 'riley', message: 'Your move?', gameId: 'game-1' })
        expect(sendAdminMessageEmail).toHaveBeenCalledWith(
            expect.objectContaining({
                game: {
                    title: 'Fresh Fish',
                    gameName: 'Autumn League · Table 2',
                    url: 'https://example.test/game/game-1'
                }
            })
        )
    })

    it('refuses a game the account does not play in, or that does not exist', async () => {
        const { messages, sendAdminMessageEmail } = setup()
        await expect(
            messages.send({ userId: 'other', message: 'Hi', gameId: 'game-1' })
        ).rejects.toBeInstanceOf(UserIsNotAllowedPlayerError)
        await expect(
            messages.send({ userId: 'riley', message: 'Hi', gameId: 'missing' })
        ).rejects.toBeInstanceOf(GameNotFoundError)
        expect(sendAdminMessageEmail).not.toHaveBeenCalled()
    })

    it('refuses accounts that cannot be emailed', async () => {
        const { messages, sendAdminMessageEmail } = setup()
        for (const userId of ['gone', 'banned', 'noemail']) {
            await expect(messages.send({ userId, message: 'Hi' })).rejects.toBeInstanceOf(
                UserNotEmailableError
            )
        }
        await expect(messages.send({ userId: 'nobody', message: 'Hi' })).rejects.toBeInstanceOf(
            NotFoundError
        )
        expect(sendAdminMessageEmail).not.toHaveBeenCalled()
    })
})
