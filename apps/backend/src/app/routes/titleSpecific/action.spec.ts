import fastifyAuth from '@fastify/auth'
import { ActionSource, GameAction, Role, type User, UserStatus, Visibility } from '@tabletop/common'
import Fastify from 'fastify'
import { Type, type TSchema } from 'typebox'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { errorStatusCode } from '../../lib/errorStatusCode.js'
import applyActionRoute from './action.js'
import { routeTestDefinition } from './tests/routeTestDefinition.js'
import { TitleValidation } from '../../../runtime/titleValidation.js'

const user: User = {
    id: 'user-1',
    status: UserStatus.Active,
    roles: [Role.User],
    externalIds: []
}

const definition = routeTestDefinition('action-test', 'Tests applying an Action to a hosted Game.')

const TestAction = Type.Omit(GameAction, ['undoPatch', 'forwardPatch'])

// A choice whose first variant is closed, like a standing instruction's pass-or-buy
const ChoiceAction = Type.Object(
    {
        ...TestAction.properties,
        choice: Type.Union([
            Type.Object({ kind: Type.Literal('pass') }, { additionalProperties: false }),
            Type.Object(
                { kind: Type.Literal('buy'), companyId: Type.String() },
                { additionalProperties: false }
            )
        ])
    },
    { additionalProperties: false }
)

// A rule JSON Schema cannot express; TypeBox enforces it where AJV used to pass it through
const EvenAction = Type.Object(
    {
        ...TestAction.properties,
        count: Type.Refine(Type.Integer(), (count) => count % 2 === 0, 'count must be even')
    },
    { additionalProperties: false }
)

async function createServer(actionSchema: TSchema = TestAction) {
    const server = Fastify()
    server.setErrorHandler((error, _request, reply) =>
        reply.code(errorStatusCode(error)).send({ message: error.message })
    )
    await server.register(fastifyAuth)

    Reflect.set(server, 'verifyActiveUser', async (request: { user?: User }) => {
        request.user = user
    })
    Reflect.set(server, 'verifyRoleUser', async () => undefined)

    const perspective: Visibility.Perspective = {
        kind: 'player',
        playerId: 'player-1'
    }
    const representation = {
        game: { id: 'game-1' },
        actions: [
            {
                id: 'action-1',
                gameId: 'game-1',
                source: ActionSource.User,
                type: 'test-action',
                index: 0
            }
        ],
        missingActions: [
            {
                id: 'missing-action',
                gameId: 'game-1',
                source: ActionSource.User,
                type: 'earlier-action',
                index: 0
            }
        ],
        perspective
    }
    const applyActionToGame = vi.fn(async () => representation)
    Reflect.set(server, 'gameService', { applyActionToGame })
    server.decorate('titleValidation', new TitleValidation())

    const title = {
        ...definition,
        runtime: { ...definition.runtime, apiActions: { 'test-action': actionSchema } }
    }
    await server.register(applyActionRoute.bind(undefined, () => title))
    return { applyActionToGame, representation, server, title }
}

function postAction(
    server: ReturnType<typeof Fastify>,
    fields: Record<string, unknown> = {},
    body: Record<string, unknown> = { gameId: 'game-1' }
) {
    return server.inject({
        method: 'POST',
        url: '/action/test-action',
        payload: {
            ...body,
            action: {
                id: 'action-1',
                gameId: 'game-1',
                source: ActionSource.User,
                type: 'test-action',
                ...fields
            }
        }
    })
}

describe('POST /action/:actionType', () => {
    const servers = new Set<ReturnType<typeof Fastify>>()

    afterEach(async () => {
        await Promise.all([...servers].map((server) => server.close()))
        servers.clear()
    })

    it('returns the complete Action results representation as its payload', async () => {
        const { applyActionToGame, representation, server, title } = await createServer()
        servers.add(server)

        const response = await postAction(server, { source: ActionSource.System })

        expect(response.statusCode).toBe(200)
        expect(response.json()).toEqual({
            status: 'ok',
            payload: representation
        })
        expect(applyActionToGame).toHaveBeenCalledWith({
            definition: title,
            action: expect.objectContaining({
                id: 'action-1',
                source: ActionSource.User,
                type: 'test-action'
            }),
            user
        })
    })

    it('passes on the plan that starts with the Action', async () => {
        const { applyActionToGame, server } = await createServer()
        servers.add(server)
        const step = {
            id: 'step-1',
            gameId: 'game-1',
            source: ActionSource.User,
            type: 'other-action',
            field: 'a'
        }

        const response = await postAction(server, {}, { gameId: 'game-1', plan: [step] })

        expect(response.statusCode).toBe(200)
        expect(applyActionToGame).toHaveBeenCalledWith(expect.objectContaining({ plan: [step] }))
    })

    it('passes a replay context on and refuses one it does not know', async () => {
        const { applyActionToGame, server } = await createServer()
        servers.add(server)
        const replayContext = { kind: 'replayStep', undoneActionId: 'undone-1' }

        const accepted = await postAction(server, {}, { gameId: 'game-1', replayContext })
        const refused = await postAction(
            server,
            {},
            { gameId: 'game-1', replayContext: { kind: 'bridge', undoneActionId: 'undone-1' } }
        )

        expect(accepted.statusCode).toBe(200)
        expect(applyActionToGame).toHaveBeenCalledTimes(1)
        expect(applyActionToGame).toHaveBeenCalledWith(expect.objectContaining({ replayContext }))
        expect(refused.statusCode).toBe(400)
    })

    it('passes on the position the Action was chosen on and refuses a malformed one', async () => {
        const { applyActionToGame, server } = await createServer()
        servers.add(server)
        const seen = { actionCount: 4, actionChecksum: -12, afterMoveId: 'action-0' }

        const accepted = await postAction(server, {}, { gameId: 'game-1', seen })
        const refused = await postAction(server, {}, { gameId: 'game-1', seen: { actionCount: 4 } })

        expect(accepted.statusCode).toBe(200)
        expect(applyActionToGame).toHaveBeenCalledTimes(1)
        expect(applyActionToGame).toHaveBeenCalledWith(expect.objectContaining({ seen }))
        expect(refused.statusCode).toBe(400)
    })

    it('keeps every field of a later variant in a union', async () => {
        const { applyActionToGame, server } = await createServer(ChoiceAction)
        servers.add(server)
        const choice = { kind: 'buy', companyId: 'C' }

        const response = await postAction(server, { choice })

        expect(response.statusCode).toBe(200)
        expect(applyActionToGame).toHaveBeenCalledWith(
            expect.objectContaining({ action: expect.objectContaining({ choice }) })
        )
    })

    it.each([
        [
            'an unknown field at the top of the Action',
            { unknown: true, choice: { kind: 'pass' } },
            'body/action must not have additional properties'
        ],
        [
            'an unknown field inside a union variant',
            { choice: { kind: 'pass', unknown: true } },
            'body/action/choice must not have additional properties'
        ],
        [
            'a choice that matches no variant',
            { choice: { kind: 'buy' } },
            'body/action/choice must have required properties companyId'
        ]
    ])('rejects %s', async (_case, fields, message) => {
        const { applyActionToGame, server } = await createServer(ChoiceAction)
        servers.add(server)

        const response = await postAction(server, fields)

        expect(response.statusCode).toBe(400)
        expect(response.json().message).toContain(message)
        expect(applyActionToGame).not.toHaveBeenCalled()
    })

    it('rejects a request without the game id', async () => {
        const { applyActionToGame, server } = await createServer()
        servers.add(server)

        const response = await postAction(server, {}, {})

        expect(response.statusCode).toBe(400)
        expect(response.json().message).toContain('body must have required properties gameId')
        expect(applyActionToGame).not.toHaveBeenCalled()
    })

    it('rejects an Action for a different game', async () => {
        const { applyActionToGame, server } = await createServer()
        servers.add(server)

        const response = await postAction(server, {}, { gameId: 'game-2' })

        expect(response.statusCode).toBe(400)
        expect(response.json().message).toBe(
            'Invalid test-action action: the Action is for a different game'
        )
        expect(applyActionToGame).not.toHaveBeenCalled()
    })

    it('rejects an Action whose refinement fails before the title sees it', async () => {
        const { applyActionToGame, server } = await createServer(EvenAction)
        servers.add(server)

        const response = await postAction(server, { count: 3 })

        expect(response.statusCode).toBe(400)
        expect(response.json().message).toContain('body/action/count count must be even')
        expect(applyActionToGame).not.toHaveBeenCalled()
    })
})
