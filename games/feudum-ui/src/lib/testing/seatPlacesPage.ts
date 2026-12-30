import { DomFlightStage } from '$lib/animators/flightAnchors.js'

const Seat = 'p2'

export interface SeatPlacesTable {
    side(): 'left' | 'right'
    searches(): number
    addPanel(playerId?: string): HTMLElement
    forget(): void
}

export function seatPlacesTable(): SeatPlacesTable {
    const table = document.createElement('div')
    table.setAttribute('data-game-ui', '')
    const layer = document.createElement('div')
    Object.assign(layer.style, { position: 'fixed', inset: '0' })
    table.append(layer)
    document.body.replaceChildren(table)
    let searches = 0
    const search = table.querySelector.bind(table)
    table.querySelector = (place: string) => {
        searches += place === `[data-seat-panel="${Seat}"]` ? 1 : 0
        return search(place)
    }
    const stage = new DomFlightStage(layer)
    return {
        side: () => {
            const { x } = stage.locate({ kind: 'seat', playerId: Seat, part: { part: 'cards' } })
            return x < 0 ? 'left' : 'right'
        },
        searches: () => searches,
        addPanel: (playerId = Seat) => {
            const panel = document.createElement('div')
            panel.setAttribute('data-seat-panel', playerId)
            const past = { position: 'fixed', left: '-200px', width: '100px', height: '50px' }
            Object.assign(panel.style, past)
            table.append(panel)
            return panel
        },
        forget: () => stage.forget()
    }
}
