import Fastify, { type FastifyInstance } from 'fastify'
import { Role, UserStatus, type User } from '@tabletop/common'
import {
    UserService,
    type EmailRecipient,
    type EmailService,
    type PasswordResetEmail
} from '@tabletop/backend-services'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
    vi.stubEnv('GCLOUD_PROJECT', 'demo-tabletop')
    vi.stubEnv('FRONTEND_HOST', 'https://site.test')
})
import { LoggingBoundary } from '../../../lib/logging.js'
import {
    apiErrorShape,
    memoryTokens,
    memoryUserStore,
    recordingTasks
} from '../../../tests/accountFixture.js'
import sendPasswordResetEmail from './sendPasswordResetEmail.js'
import sendAuthVerificationEmail from './sendAuthVerificationEmail.js'
import sendVerificationEmail from './sendVerificationEmail.js'
import sendEmailChangeVerification from './sendEmailChangeVerification.js'

const SECRET = 'SYNTHETIC-AUDIT-SECRET-5d2e'
const RESET_CHALLENGE = `account-1.${SECRET}`

type Delivery =
    | { kind: 'verification'; token: string; to: EmailRecipient }
    | ({ kind: 'reset' } & PasswordResetEmail)

class RecordingEmailService implements EmailService {
    readonly deliveries: Delivery[] = []
    failure?: Error

    async sendVerificationEmail(token: string, to: EmailRecipient): Promise<void> {
        this.deliver({ kind: 'verification', token, to })
    }
    async sendPasswordResetEmail({ url, username, to }: PasswordResetEmail): Promise<void> {
        this.deliver({ kind: 'reset', url, username, to })
    }
    async sendAccountChangedNotificationEmail(): Promise<void> {}
    async sendGameInvitationEmail(): Promise<void> {}
    async sendGameEndEmail(): Promise<void> {}
    async sendTournamentResultsEmail(): Promise<void> {}
    async sendLeagueSignUpEmail(): Promise<void> {}
    async sendLeagueSeasonStartEmail(): Promise<void> {}
    async sendLeagueSeasonResultsEmail(): Promise<void> {}
    async sendTimeDifferenceNoticeEmail(): Promise<void> {}
    async sendTurnStalledEmail(): Promise<void> {}
    async sendAdminMessageEmail(): Promise<void> {}

    private deliver(delivery: Delivery) {
        if (this.failure) throw this.failure
        this.deliveries.push(delivery)
    }
}

function person(): User {
    return {
        id: 'account-1',
        username: 'Person',
        email: 'person@example.test',
        emailVerified: true,
        seenLocale: 'de',
        timeZone: 'Europe/Berlin',
        status: UserStatus.Active,
        roles: [Role.User],
        externalIds: []
    }
}

const servers = new Set<FastifyInstance>()
afterEach(async () => {
    for (const server of servers) await server.close()
    servers.clear()
})

async function taskServer() {
    const lines: string[] = []
    const consoleLines: string[] = []
    vi.spyOn(console, 'log').mockImplementation((...args) => {
        consoleLines.push(args.map(String).join(' '))
    })
    vi.spyOn(console, 'error').mockImplementation((...args) => {
        consoleLines.push(args.map(String).join(' '))
    })
    const server = Fastify({
        logger: {
            ...new LoggingBoundary().loggerOptions,
            stream: {
                write: (line: string) => {
                    lines.push(line)
                }
            }
        }
    })
    servers.add(server)
    apiErrorShape(server)
    const { store } = memoryUserStore(person())
    const emails = new RecordingEmailService()
    server.decorate(
        'userService',
        new UserService(store, memoryTokens().tokenService, recordingTasks().tasks)
    )
    server.decorate('emailService', emails)
    await server.register(sendPasswordResetEmail, { prefix: '/tasks' })
    await server.register(sendAuthVerificationEmail, { prefix: '/tasks' })
    await server.register(sendVerificationEmail, { prefix: '/tasks' })
    await server.register(sendEmailChangeVerification, { prefix: '/tasks' })
    const run = (task: string, userId: string, token: string, email?: string) =>
        server.inject({ method: 'POST', url: `/tasks/${task}`, payload: { userId, token, email } })
    return { run, emails, logged: () => [...lines, ...consoleLines].join('') }
}

describe('credential email tasks', () => {
    it('delivers an address-change code to its explicit destination while the Account retains its old email', async () => {
        const { run, emails, logged } = await taskServer()
        const response = await run(
            'sendEmailChangeVerification',
            'account-1',
            SECRET,
            'pending@example.test'
        )
        expect(response.statusCode).toBe(200)
        expect(emails.deliveries).toEqual([
            {
                kind: 'verification',
                token: SECRET,
                to: { email: 'pending@example.test', locale: 'de', timeZone: 'Europe/Berlin' }
            }
        ])
        expect(logged()).not.toContain(SECRET)
    })

    it('never falls back to the current address when an email-change task has no destination', async () => {
        const { run, emails } = await taskServer()
        const response = await run('sendEmailChangeVerification', 'account-1', SECRET)
        expect(response.statusCode).toBe(400)
        expect(emails.deliveries).toEqual([])
    })
    it('deliver the Set Password link, naming the username, without logging the challenge', async () => {
        const { run, emails, logged } = await taskServer()

        const response = await run('sendPasswordResetEmail', 'account-1', RESET_CHALLENGE)

        expect(response.statusCode).toBe(200)
        expect(emails.deliveries).toEqual([
            {
                kind: 'reset',
                url: `https://site.test/email/passwordReset/${RESET_CHALLENGE}?username=Person`,
                to: { email: 'person@example.test', locale: 'de', timeZone: 'Europe/Berlin' },
                username: 'Person'
            }
        ])
        expect(logged()).toContain('"userId":"account-1"')
        expect(logged()).toContain('"kind":"password-reset"')
        expect(logged()).toContain('Sending credential email')
        expect(logged()).not.toContain(SECRET)
    })

    it('deliver verification and Sensitive Change codes without logging them', async () => {
        const { run, emails, logged } = await taskServer()

        expect((await run('sendVerificationEmail', 'account-1', '123456')).statusCode).toBe(200)
        expect((await run('sendAuthVerificationEmail', 'account-1', '654321')).statusCode).toBe(200)

        expect(
            emails.deliveries.map((delivery) => delivery.kind === 'verification' && delivery.token)
        ).toEqual(['123456', '654321'])
        expect(logged()).toContain('"kind":"email-verification"')
        expect(logged()).toContain('"kind":"sensitive-change"')
        expect(logged()).not.toContain('123456')
        expect(logged()).not.toContain('654321')
    })

    it('report a failed delivery without the challenge, even when the provider quotes it', async () => {
        const { run, emails, logged } = await taskServer()
        emails.failure = Object.assign(new Error(`Resend rejected ${RESET_CHALLENGE}`), {
            response: { body: { token: RESET_CHALLENGE, reason: 'rate limited' } }
        })

        const response = await run('sendPasswordResetEmail', 'account-1', RESET_CHALLENGE)

        expect(response.statusCode).toBe(500)
        expect(response.json().error.name).toBe('EmailDeliveryError')
        expect(response.body).not.toContain(SECRET)
        expect(logged()).toContain('"level":50')
        expect(logged()).toContain('EmailDeliveryError')
        expect(logged()).toContain('Resend rejected')
        expect(logged()).toContain('"kind":"password-reset"')
        expect(logged()).not.toContain(SECRET)
    })

    it('report a missing recipient without the challenge', async () => {
        const { run, emails, logged } = await taskServer()

        const response = await run('sendPasswordResetEmail', 'nobody', RESET_CHALLENGE)

        expect(response.statusCode).toBe(200)
        expect(emails.deliveries).toEqual([])
        expect(logged()).toContain('cannot send credential email')
        expect(logged()).toContain('"userId":"nobody"')
        expect(logged()).not.toContain(SECRET)
    })
})
