import type { Attachment } from 'svelte/attachments'

export type Center = { x: number; y: number; width: number }

export function centerOf(element: Element): Center {
    const rect = element.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width }
}

// The board is scaled to fit, so screen distances are divided by the element's on-screen scale.
export function scaleOf(element: HTMLElement): number {
    return element.offsetWidth > 0 ? element.getBoundingClientRect().width / element.offsetWidth : 1
}

// Keeps `elements[key]` pointing at the mounted node while it is mounted.
export function register(elements: Map<string, HTMLElement>, key: string): Attachment<HTMLElement> {
    return (node) => {
        elements.set(key, node)
        return () => {
            if (elements.get(key) === node) {
                elements.delete(key)
            }
        }
    }
}

const Board = 'board'
const MyHand = 'myHand'
const Stock = 'stock'
const MyDiscards = 'myDiscards'

// Where cards are on the table, for the animators to fly them from and to. Each element registers
// itself while it is mounted.
export class CardPlaces {
    // Face-up cards a player holds: my hand's slots.
    private held = new Map<string, HTMLElement>()
    private seats = new Map<string, HTMLElement>()
    private trickPiles = new Map<string, HTMLElement>()
    private singles = new Map<string, HTMLElement>()
    // Cards turned up for trumps in the middle of the table.
    private turned = new Map<string, HTMLElement>()
    // My discards' places in the row beside my hand.
    private discarded = new Map<string, HTMLElement>()

    discardedCard(cardId: string): Attachment<HTMLElement> {
        return register(this.discarded, cardId)
    }

    discardedElement(cardId: string): HTMLElement | undefined {
        return this.discarded.get(cardId)
    }

    turnedCard(cardId: string): Attachment<HTMLElement> {
        return register(this.turned, cardId)
    }

    turnedElement(cardId: string): HTMLElement | undefined {
        return this.turned.get(cardId)
    }

    heldCard(cardId: string): Attachment<HTMLElement> {
        return register(this.held, cardId)
    }

    seat(playerId: string): Attachment<HTMLElement> {
        return register(this.seats, playerId)
    }

    // Where a seat counts the tricks it has won, which won tricks go to.
    trickPile(playerId: string): Attachment<HTMLElement> {
        return register(this.trickPiles, playerId)
    }

    board(): Attachment<HTMLElement> {
        return register(this.singles, Board)
    }

    myHand(): Attachment<HTMLElement> {
        return register(this.singles, MyHand)
    }

    stock(): Attachment<HTMLElement> {
        return register(this.singles, Stock)
    }

    // Where my discards lie beside my hand until the first card is led.
    myDiscards(): Attachment<HTMLElement> {
        return register(this.singles, MyDiscards)
    }

    heldElement(cardId: string): HTMLElement | undefined {
        return this.held.get(cardId)
    }

    seatOf(playerId: string): HTMLElement | undefined {
        return this.seats.get(playerId)
    }

    trickPileOf(playerId: string): HTMLElement | undefined {
        return this.trickPiles.get(playerId)
    }

    // The last of the card backs a seat shows, the one a card leaves from or lands on.
    lastBackOf(playerId: string): HTMLElement | undefined {
        return this.backsOf(playerId).at(-1)
    }

    backsOf(playerId: string): HTMLElement[] {
        const seat = this.seats.get(playerId)
        return seat ? [...seat.querySelectorAll<HTMLElement>('.backs > .back')] : []
    }

    boardElement(): HTMLElement | undefined {
        return this.singles.get(Board)
    }

    myHandElement(): HTMLElement | undefined {
        return this.singles.get(MyHand)
    }

    stockElement(): HTMLElement | undefined {
        return this.singles.get(Stock)
    }

    // The backs drawn in the stock's pile, from the bottom up.
    stockBacks(): HTMLElement[] {
        const stock = this.stockElement()
        return stock ? [...stock.querySelectorAll<HTMLElement>(':scope > .back')] : []
    }

    myDiscardsElement(): HTMLElement | undefined {
        return this.singles.get(MyDiscards)
    }
}
