import type { FastifyInstance, FastifyReply, FastifyRequest, RouteGenericInterface } from 'fastify'
import { assertExists } from '@tabletop/common'
import { rejectWhenExceeded } from './budgetExceeded.js'

export interface OperationBudget<Route extends RouteGenericInterface> {
    operation: string
    max: number
    timeWindow: string
    subject: (request: FastifyRequest<Route>) => string
}

export const caseInsensitiveSubject = (value: string) => value.trim().toLowerCase()

export function authenticatedAccountSubject(request: FastifyRequest): string {
    assertExists(request.user, 'An account budget requires an authenticated user')
    return request.user.id
}

export type PasswordAuthenticationTarget = { accountId: string } | { unknownLogin: string }

export function passwordAuthenticationBudget(fastify: FastifyInstance) {
    const consume = budgetConsumer(fastify, {
        operation: 'login',
        max: 20,
        timeWindow: '15 minutes'
    })
    return (request: FastifyRequest, reply: FastifyReply, target: PasswordAuthenticationTarget) =>
        consume(
            request,
            reply,
            'accountId' in target
                ? `account:${target.accountId}`
                : `unknown:${caseInsensitiveSubject(target.unknownLogin)}`
        )
}

export function operationBudget<Route extends RouteGenericInterface>(
    fastify: FastifyInstance,
    { subject, ...budget }: OperationBudget<Route>
) {
    const consume = budgetConsumer(fastify, budget)
    return (request: FastifyRequest<Route>, reply: FastifyReply) =>
        consume(request, reply, subject(request))
}

function budgetConsumer(
    fastify: FastifyInstance,
    budget: Pick<OperationBudget<RouteGenericInterface>, 'operation' | 'max' | 'timeWindow'>
) {
    const subjects = new WeakMap<FastifyRequest, string>()
    const consume = fastify.createRateLimit({
        max: budget.max,
        timeWindow: budget.timeWindow,
        keyGenerator: (request) => {
            const subject = subjects.get(request)
            assertExists(subject, 'An operation budget must resolve its subject before counting')
            return `${budget.operation}:${subject}`
        }
    })
    return async (request: FastifyRequest, reply: FastifyReply, subject: string) => {
        subjects.set(request, subject)
        rejectWhenExceeded(reply, await consume(request), `${budget.operation} attempts`)
    }
}
