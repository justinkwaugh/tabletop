import { FastifyInstance } from 'fastify'
import { emailRecipient } from '@tabletop/backend-services'
import { credentialEmailTask } from '../../../lib/credentialEmailTask.js'

const FRONTEND_HOST = process.env['FRONTEND_HOST'] || ''

// The username lets the reset page tell the browser's password manager which login it updates.
function passwordResetUrl(token: string, username: string | undefined): string {
    const page = `${FRONTEND_HOST}/email/passwordReset/${token}`
    return username ? `${page}?${new URLSearchParams({ username })}` : page
}

export default async function (fastify: FastifyInstance) {
    credentialEmailTask(fastify, {
        path: '/sendPasswordResetEmail',
        kind: 'password-reset',
        deliver: (account, token) =>
            fastify.emailService.sendPasswordResetEmail({
                url: passwordResetUrl(token, account.username),
                username: account.username,
                to: emailRecipient(account.email, account)
            })
    })
}
