import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, GameAction, HydratableAction, range } from '@tabletop/common'
import { HydratedBridgesGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { type Migrant, Migration, MigrationOutcome, resolveMigration } from '../model/migration.js'

export type BeginJourney = Type.Static<typeof BeginJourney>
export const BeginJourney = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.BeginJourney),
            playerId: Type.String(),
            from: Type.Number(),
            to: Type.Number(),
            metadata: Type.Optional(Migration)
        })
    ])
)

export const BeginJourneyValidator = Compile(BeginJourney)

export function isBeginJourney(action?: GameAction): action is BeginJourney {
    return action?.type === ActionType.BeginJourney
}

export class HydratedBeginJourney
    extends HydratableAction<typeof BeginJourney>
    implements BeginJourney
{
    declare type: ActionType.BeginJourney
    declare playerId: string
    declare from: number
    declare to: number
    declare metadata?: Migration

    constructor(data: BeginJourney) {
        super(data, BeginJourneyValidator)
    }

    apply(state: HydratedBridgesGameState) {
        const { valid: validSource, reason: sourceErrorReason } =
            HydratedBeginJourney.isValidSourceVillage(state, this.playerId, this.from)
        if (!validSource) {
            throw Error(sourceErrorReason)
        }

        const { valid: validDestination, reason: destErrorReason } =
            HydratedBeginJourney.isValidDestinationVillage(state, this.to, this.from)
        if (!validDestination) {
            throw Error(destErrorReason)
        }

        const migration = resolveMigration(state.board, this.from, this.to)
        this.metadata = migration
        for (const migrant of migration.migrants) {
            this.migrate(state, migrant)
        }

        const origin = state.board.villages[this.from]
        const destination = state.board.villages[this.to]
        origin.neighbors = origin.neighbors.filter((neighbor) => neighbor !== this.to)
        destination.neighbors = destination.neighbors.filter((neighbor) => neighbor !== this.from)

        for (const village of migration.peace) {
            state.board.villages[village].stone = true
            state.stones--
        }

        state.score()
    }

    private migrate(state: HydratedBridgesGameState, migrant: Migrant) {
        const { discipline, playerId, outcome, displaced } = migrant
        const origin = state.board.villages[this.from]
        const destination = state.board.villages[this.to]

        origin.getMasterAndStudents(discipline).student = false

        switch (outcome) {
            case MigrationOutcome.Returns:
                state.getPlayerState(playerId).addPiece(discipline)
                return
            case MigrationOutcome.Joins:
                destination.addStudent(discipline, playerId)
                return
            case MigrationOutcome.Displaces:
                assertExists(displaced, 'A displacing student displaces someone')
                range(0, displaced.scholars).forEach(() =>
                    state.getPlayerState(displaced.playerId).addPiece(discipline)
                )
                destination.removeScholars(discipline)
                destination.addMaster(discipline, playerId)
                return
            case MigrationOutcome.Settles:
                destination.addMaster(discipline, playerId)
        }
    }

    static isValidSourceVillage(
        state: HydratedBridgesGameState,
        playerId: string,
        village: number
    ): { valid: boolean; reason: string } {
        const board = state.board
        if (!board.hasVillage(village)) {
            return { valid: false, reason: `Invalid Village ${village}` }
        }

        const selectedVillage = board.villages[village]
        if (selectedVillage.isAtPeace()) {
            return { valid: false, reason: `Village ${village} is at peace` }
        }

        if (selectedVillage.numberOfStudentsForPlayer(playerId) === 0) {
            return {
                valid: false,
                reason: `Player ${playerId} has no students in village ${selectedVillage}`
            }
        }

        return { valid: true, reason: '' }
    }

    static isValidDestinationVillage(
        state: HydratedBridgesGameState,
        village: number,
        from: number
    ): { valid: boolean; reason: string } {
        const board = state.board
        if (!board.hasVillage(village)) {
            return { valid: false, reason: `Invalid Village ${village}` }
        }

        const sourceVillage = board.villages[from]
        if (!sourceVillage.neighbors.includes(village)) {
            return { valid: false, reason: `Village ${village} is not connected to ${from}` }
        }

        return { valid: true, reason: '' }
    }
}
