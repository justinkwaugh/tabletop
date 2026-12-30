export type Settlement = 'inn' | 'city'

export const SETTLEMENT_SHAPES: Record<Settlement, { walls: string; door: string }> = {
    inn: { walls: 'M-23 24V-4L0 -28 23 -4V24Z', door: 'M-7 22V5H7V22Z' },
    city: {
        walls: 'M-24 -20H-12V-12H-6V-20H6V-12H12V-20H24V22H-24Z',
        door: 'M-7 21V4H7V21Z'
    }
}
