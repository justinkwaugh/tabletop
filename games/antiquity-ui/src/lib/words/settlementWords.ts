import type { Settlement } from '$lib/map/landShapes.js'

export const SETTLEMENT_WORDS: Record<Settlement, { name: string; gist: string }> = {
    inn: { name: 'Inn', gist: 'Extends your zone, needs a Brewery' },
    city: { name: 'City', gist: '6 by 6 squares, up to 4' }
}
