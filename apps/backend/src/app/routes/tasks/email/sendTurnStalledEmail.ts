import { FastifyInstance } from 'fastify'
import { GameStatus, receivesGameEmail } from '@tabletop/common'
import { TurnStalledEmailTask, emailRecipient } from '@tabletop/backend-services'

const FRONTEND_HOST = process.env['FRONTEND_HOST'] || ''

export default async function (fastify: FastifyInstance) {
    fastify.post<{ Body: TurnStalledEmailTask }>(
        '/sendTurnStalledEmail',
        { schema: { body: TurnStalledEmailTask } },
        async function (request, reply) {
            const { userId, gameId, toEmail, eventName, days } = request.body
            const [game, recipient, turnNotificationsOn] = await Promise.all([
                fastify.gameService.getGame({ gameId }),
                fastify.userService.getUser(userId),
                fastify.notificationService.hasUserDirectSubscription(userId)
            ])
            const yourTurn = game?.players.some(
                (player) => player.userId === userId && game.activePlayerIds?.includes(player.id)
            )
            if (game?.status !== GameStatus.Started || !yourTurn) {
                fastify.log.info(
                    `Game ${gameId} no longer waits on ${userId}, skipping stall email`
                )
                return reply.code(200).send()
            }
            if (!recipient || !receivesGameEmail(recipient)) return reply.code(200).send()
            const definition = fastify.gameService.getTitle(game.typeId)
            if (!definition) {
                fastify.log.error(`Title ${game.typeId} not supported, cannot send stall email`)
                return reply.code(200).send()
            }
            await fastify.emailService.sendTurnStalledEmail({
                title: definition.info.metadata.name,
                gameName: game.name,
                eventName,
                days,
                turnNotificationsOn,
                url: `${FRONTEND_HOST}/game/${gameId}`,
                notificationsUrl: `${FRONTEND_HOST}/notifications`,
                to: emailRecipient(toEmail, recipient)
            })
            return reply.code(200).send()
        }
    )
}
