import { describe, expect, it, vi } from 'vitest'
import type { Resend } from 'resend'
import { ResendEmailService } from './resendEmailService.js'
import type { EmailRecipient } from './emailService.js'

const player: EmailRecipient = { email: 'player@example.com', locale: 'en' }

async function serviceWithSpiedSend(replyTo?: string) {
    const service = await ResendEmailService.createEmailService(
        { getSecret: async () => 're_test_key' },
        { replyTo }
    )
    const emails: Resend['emails'] = Reflect.get(Reflect.get(service, 'resend'), 'emails')
    const send = vi.spyOn(emails, 'send').mockResolvedValue({
        data: { id: 'email-1' },
        error: null,
        headers: null
    })
    return { service, send }
}

describe('ResendEmailService', () => {
    it('renders the template when it sends', async () => {
        const { service, send } = await serviceWithSpiedSend()
        await service.sendVerificationEmail('verification-token', player)
        expect(send).toHaveBeenCalledWith(
            expect.objectContaining({
                to: 'player@example.com',
                html: expect.stringContaining('verification-token')
            })
        )
    })

    it('sends a plain-text part alongside the HTML', async () => {
        const { service, send } = await serviceWithSpiedSend()
        await service.sendPasswordResetEmail({
            url: 'https://boardtogether.games/email/passwordReset/reset-token',
            username: 'PlayerOne',
            to: player
        })
        const [payload] = send.mock.calls[0]
        const text = 'text' in payload ? payload.text : undefined
        expect(text?.startsWith('BOARD TOGETHER\n\nReset your password')).toBe(true)
        expect(text).toContain('Your username\n\nPlayerOne')
        expect(text).toContain(
            'Reset password https://boardtogether.games/email/passwordReset/reset-token'
        )
        expect(text).not.toContain('<')
    })

    it("writes the subject and dates in the recipient's language and time zone", async () => {
        const { service, send } = await serviceWithSpiedSend()
        await service.sendLeagueSignUpEmail({
            to: { email: 'spieler@example.com', locale: 'de', timeZone: 'Europe/Berlin' },
            reminder: false,
            leagueName: 'Frischfisch-Liga',
            title: 'Fresh Fish',
            seasonNumber: 2,
            level: 'B',
            closesAt: Date.UTC(2026, 9, 23, 18),
            url: 'https://boardtogether.games/leagues/frischfisch'
        })
        const [payload] = send.mock.calls[0]
        expect(payload.subject).toBe('Die Anmeldung für Frischfisch-Liga, Saison 2, ist geöffnet')
        const text = 'text' in payload ? payload.text : undefined
        expect(text).toContain('bevor die Anmeldung am Freitag, 23. Oktober um 20:00 MESZ endet')
    })

    it('tells a recipient with no known time zone the time in UTC', async () => {
        const { service, send } = await serviceWithSpiedSend()
        await service.sendLeagueSignUpEmail({
            to: player,
            reminder: false,
            leagueName: 'Fresh Fish League',
            title: 'Fresh Fish',
            seasonNumber: 2,
            level: 'B',
            closesAt: Date.UTC(2026, 9, 23, 18),
            url: 'https://boardtogether.games/leagues/fresh-fish-league'
        })
        const [payload] = send.mock.calls[0]
        expect(payload.subject).toBe('Sign-up for Fresh Fish League Season 2 is open')
        const text = 'text' in payload ? payload.text : undefined
        expect(text).toContain('before sign-up closes on Friday, October 23 at 6:00 PM UTC.')
    })

    it("sends an administrator's message about a game with a reply address", async () => {
        const { service, send } = await serviceWithSpiedSend('help@example.test')
        await service.sendAdminMessageEmail({
            message: 'Hi Riley,\n\nCan you still play?\nReply if not.',
            game: {
                title: 'Fresh Fish',
                gameName: 'Autumn League · Table 2',
                url: 'https://boardtogether.games/game/abc'
            },
            siteUrl: 'https://boardtogether.games',
            to: player
        })
        const [payload] = send.mock.calls[0]
        expect(payload.subject).toBe('A message about Autumn League · Table 2')
        expect(payload.replyTo).toBe('help@example.test')
        const text = 'text' in payload ? payload.text : undefined
        expect(text).toContain('Hi Riley,\n\nCan you still play?\nReply if not.')
        expect(text).toContain('You can reply to this email.')
        expect(text).toContain('Open the game https://boardtogether.games/game/abc')
    })

    it("sends an administrator's message about no game", async () => {
        const { service, send } = await serviceWithSpiedSend()
        await service.sendAdminMessageEmail({
            message: 'Hello',
            siteUrl: 'https://boardtogether.games',
            to: player
        })
        const [payload] = send.mock.calls[0]
        expect(payload.subject).toBe('A message from Board Together')
        expect(payload).not.toHaveProperty('replyTo')
        const text = 'text' in payload ? payload.text : undefined
        expect(text).toContain('Open Board Together https://boardtogether.games')
        expect(text).not.toContain('You can reply to this email.')
    })

    it('sends no reply address on other emails', async () => {
        const { service, send } = await serviceWithSpiedSend('help@example.test')
        await service.sendVerificationEmail('verification-token', player)
        expect(send.mock.calls[0][0]).not.toHaveProperty('replyTo')
    })

    it('offers no reply when no reply address is set', async () => {
        const { service, send } = await serviceWithSpiedSend()
        await service.sendTurnStalledEmail({
            title: 'Fresh Fish',
            gameName: 'Autumn League · Table 2',
            eventName: 'Autumn League',
            days: 2,
            turnNotificationsOn: true,
            url: 'https://boardtogether.games/game/abc',
            notificationsUrl: 'https://boardtogether.games/notifications',
            to: player
        })
        const [payload] = send.mock.calls[0]
        expect(payload.subject).toBe('Autumn League · Table 2 is waiting for your move')
        expect(payload).not.toHaveProperty('replyTo')
        const text = 'text' in payload ? payload.text : undefined
        expect(text).toContain('has had no move for 2 days')
        expect(text).toContain('Let an administrator know')
        expect(text).not.toContain("You won't hear when it's your turn")
    })

    it('tells a stalled player without turn notifications how to turn them on', async () => {
        const { service, send } = await serviceWithSpiedSend('help@example.test')
        await service.sendTurnStalledEmail({
            title: 'Fresh Fish',
            gameName: 'Herbstliga · Tisch 2',
            eventName: 'Herbstliga',
            days: 3,
            turnNotificationsOn: false,
            url: 'https://boardtogether.games/game/abc',
            notificationsUrl: 'https://boardtogether.games/notifications',
            to: { email: 'spieler@example.com', locale: 'de' }
        })
        const [payload] = send.mock.calls[0]
        expect(payload.subject).toBe('„Herbstliga · Tisch 2“ wartet auf deinen Zug')
        const text = 'text' in payload ? payload.text : undefined
        expect(text).toContain('seit 3 Tagen')
        expect(text).toContain('Antworte auf diese E-Mail')
        expect(text).toContain('https://boardtogether.games/notifications')
    })
})
