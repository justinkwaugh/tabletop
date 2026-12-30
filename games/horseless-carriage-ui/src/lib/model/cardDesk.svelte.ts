import {
    MachineState,
    PlayCard,
    cellKey,
    handOf,
    spotNiche,
    type DemandCard,
    type QuadrantId,
    type Vehicle
} from '@tabletop/horseless-carriage'
import type { HorselessGameSession } from './session.svelte.js'

/** The demand card a player lays at a quadrant for the coming year. */
export class CardDesk {
    constructor(private readonly session: HorselessGameSession) {}

    playing: boolean = $derived.by(
        () => this.session.acting && this.session.machineState === MachineState.PlayingCards
    )

    hand: DemandCard[] = $derived.by(() => {
        const { me, gameState } = this.session
        if (!this.playing || !me) return []
        return handOf(gameState, me).toSorted((a, b) => a.year - b.year || a.number - b.number)
    })

    card: DemandCard | undefined = $derived.by(() => {
        const chosen = this.session.chosen('card')
        return this.hand.find(({ id }) => id === chosen)
    })

    quadrant: QuadrantId | undefined = $derived.by(() =>
        this.card ? this.session.chosen('quadrant') : undefined
    )

    /** The sparks the card would add, by niche. */
    preview: ReadonlyMap<string, Vehicle[]> = $derived.by(() => {
        const sparks = new Map<string, Vehicle[]>()
        const { card, quadrant } = this
        if (!card || !quadrant) return sparks
        for (const spot of card.spots) {
            const key = cellKey(spotNiche(spot, quadrant))
            sparks.set(key, [...(sparks.get(key) ?? []), spot.vehicle])
        }
        return sparks
    })

    isPlayable({ year }: DemandCard): boolean {
        return year <= this.session.year
    }

    // Another card is tried at the quadrant already chosen.
    chooseCard(card: DemandCard) {
        if (!this.isPlayable(card)) return
        const { quadrant } = this
        const isSame = this.card?.id === card.id
        this.session.choose('card', isSame ? undefined : card.id)
        if (!isSame && quadrant) this.session.suggest('quadrant', quadrant)
    }

    chooseQuadrant(quadrant: QuadrantId) {
        if (!this.card) return
        this.session.choose('quadrant', this.quadrant === quadrant ? undefined : quadrant)
    }

    async play() {
        const { card, quadrant } = this
        if (!card || !quadrant) return
        await this.session.submit(
            this.session.createPlayerAction(PlayCard, { cardId: card.id, quadrant })
        )
    }
}
