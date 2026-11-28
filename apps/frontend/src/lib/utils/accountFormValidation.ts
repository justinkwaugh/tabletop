import { z } from 'zod'
import { isEmailLikeUsername } from '@tabletop/common'
import { m } from '$lib/paraglide/messages'

export function emailAddress() {
    return z.email({
        error: (issue) =>
            issue.input === undefined
                ? m.auth_validation_required()
                : m.auth_validation_invalid_email()
    })
}

export function chosenUsernameErrors(username: string | undefined): string[] | undefined {
    return username && isEmailLikeUsername(username)
        ? [m.auth_validation_username_no_at()]
        : undefined
}
