import type { Attachment } from 'svelte/attachments'
import { CardPlaces, register } from '@tabletop/card-games-ui'
import type { TalonPlace } from '$lib/utils/talonView.js'

const Stack = 'stack'

// The shared places, and the talon's.
export class TablePlaces extends CardPlaces {
    private talonCards = new Map<string, HTMLElement>()
    private talon = new Map<string, HTMLElement>()

    talonCard(cardId: string): Attachment<HTMLElement> {
        return register(this.talonCards, cardId)
    }

    // Where the talon is drawn in each of its places, present even while it is elsewhere.
    talonSlot(place: TalonPlace): Attachment<HTMLElement> {
        return register(this.talon, place)
    }

    talonStack(): Attachment<HTMLElement> {
        return register(this.talon, Stack)
    }

    talonCardOf(cardId: string): HTMLElement | undefined {
        return this.talonCards.get(cardId)
    }

    talonSlotElement(place: TalonPlace): HTMLElement | undefined {
        return this.talon.get(place)
    }

    talonStackElement(): HTMLElement | undefined {
        return this.talon.get(Stack)
    }
}
