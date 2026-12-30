import { MediaQuery } from 'svelte/reactivity'
import {
    ASSEMBLY,
    AdvanceResearch,
    LAST_ASSEMBLY,
    LAST_LEVEL,
    MachineState,
    type Dimension,
    researchLeft,
    researchMoves,
    type ResearchMove
} from '@tabletop/horseless-carriage'
import type { HorselessGameSession } from './session.svelte.js'

export type TrackCard = { dimension: Dimension; level: number }

export class ResearchDesk {
    private readonly touch = new MediaQuery('pointer: coarse')

    /** The move under the mouse or the keyboard, shown on its track. */
    aimed: ResearchMove | undefined = $state()

    /** The card whose markers are listed as large keys. */
    openCard: TrackCard | undefined = $state()

    constructor(private readonly session: HorselessGameSession) {}

    /** A marker is too small for a finger, so its card is pressed first. */
    get listsMarkers(): boolean {
        return this.session.compact || this.touch.current
    }

    researching: boolean = $derived.by(
        () => this.session.acting && this.session.machineState === MachineState.Researching
    )

    left: number = $derived.by(() => {
        const { me, gameState } = this.session
        return this.researching && me ? researchLeft(gameState, me.playerId) : 0
    })

    moves: ResearchMove[] = $derived.by(() => {
        const { me, gameState } = this.session
        return this.researching && me ? researchMoves(gameState, me.playerId) : []
    })

    canMove(ownerId: string, track: ResearchMove['track']): boolean {
        return this.moves.some((move) => move.ownerId === ownerId && move.track === track)
    }

    /** Who can be moved up from a card. */
    moversOn({ dimension, level }: TrackCard): string[] {
        return this.session.gameState
            .inEngineeringOrder()
            .filter(
                (player) =>
                    player.level(dimension) === level && this.canMove(player.playerId, dimension)
            )
            .map(({ playerId }) => playerId)
    }

    open(card: TrackCard) {
        this.openCard = card
    }

    aim(move: ResearchMove) {
        this.aimed = move
    }

    /** Ends the showing of a move, unless another one is shown already. */
    release({ ownerId, track }: ResearchMove) {
        if (this.aimed?.ownerId === ownerId && this.aimed.track === track) this.aimed = undefined
    }

    levelOf(ownerId: string, track: ResearchMove['track']): number {
        const owner = this.session.gameState.getPlayerState(ownerId)
        return track === ASSEMBLY ? owner.assembly : owner.level(track)
    }

    isLast(ownerId: string, track: ResearchMove['track']): boolean {
        const last = track === ASSEMBLY ? LAST_ASSEMBLY : LAST_LEVEL
        return this.levelOf(ownerId, track) >= last
    }

    async advance({ ownerId, track }: ResearchMove) {
        if (!this.canMove(ownerId, track)) return
        this.aimed = undefined
        this.openCard = undefined
        await this.session.submit(
            this.session.createPlayerAction(AdvanceResearch, { ownerId, track })
        )
    }
}
