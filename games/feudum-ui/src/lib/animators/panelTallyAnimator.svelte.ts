import { prefersReducedMotion } from 'svelte/motion'
import type { AnimationContext } from '@tabletop/frontend-components'
import { plateCellsOf } from '$lib/model/ownPlate.js'
import { countedSupply, type SeatSupply } from '$lib/model/seatPanel.js'
import type { FlightChange, FlightPlan } from './flightPlan.js'
import { tallyThePlate, type PlateTally } from './plateTallies.js'

/** Every count here is public. */
export class PanelTallyAnimator {
    private counts: ReadonlyMap<string, number> = $state.raw(new Map())
    private generation = 0

    constructor(private readonly reduced: () => boolean = () => prefersReducedMotion.current) {}

    onGameStateChange({
        change,
        plan,
        animationContext,
        startsAt,
        stands = 0
    }: {
        readonly change: FlightChange
        readonly plan: FlightPlan
        readonly animationContext: AnimationContext
        readonly startsAt: number
        /** R-3.11.2 Seconds a Harvest's split stands before them, with reduced motion too. */
        readonly stands?: number
    }) {
        const { generation } = this
        const others = change.to.players.filter(({ playerId }) => playerId !== change.viewerId)
        const tallies = others.flatMap(({ playerId }) =>
            tallyThePlate({ ...change, viewerId: playerId }, plan.flights)
        )
        const flown = new Set(tallies.map(({ playerId, cell }) => this.cellOf(playerId, cell)))
        for (const { playerId } of others) {
            for (const { key, count } of plateCellsOf(change.to, playerId)) {
                const cell = this.cellOf(playerId, key)
                if (this.counts.has(cell) && !flown.has(cell)) {
                    this.land({ playerId, cell: key, count }, generation)
                }
            }
        }
        for (const tally of tallies) {
            animationContext.actionTimeline.call(
                () => this.land(tally, generation),
                [],
                this.reduced() ? stands : startsAt + tally.at
            )
        }
    }

    supplyOf(playerId: string, supply: SeatSupply): SeatSupply {
        return this.counts.size === 0
            ? supply
            : countedSupply(supply, (cell) => this.counts.get(this.cellOf(playerId, cell)))
    }

    settle() {
        this.generation += 1
        if (this.counts.size > 0) {
            this.counts = new Map()
        }
    }

    private cellOf(playerId: string, cell: string): string {
        return `${playerId} ${cell}`
    }

    private land(
        { playerId, cell, count }: Pick<PlateTally, 'playerId' | 'cell' | 'count'>,
        generation: number
    ) {
        if (generation === this.generation) {
            this.counts = new Map([...this.counts, [this.cellOf(playerId, cell), count]])
        }
    }
}
