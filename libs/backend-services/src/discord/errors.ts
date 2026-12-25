import { BaseError } from '@tabletop/common'

export class InvalidLocalGameError extends BaseError {
    constructor({ id }: { id: string }) {
        super({
            name: 'InvalidLocalGameError',
            message: `The game ${id} cannot be reported from a scenario`,
            metadata: { id }
        })
    }
}

export class InvalidReportedExplorationError extends BaseError {
    constructor({ gameId }: { gameId: string }) {
        super({
            name: 'InvalidReportedExplorationError',
            message: `The scenario is not an exploration of game ${gameId}`,
            metadata: { gameId }
        })
    }
}
