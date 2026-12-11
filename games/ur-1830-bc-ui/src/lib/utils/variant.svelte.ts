// The table's looks: the second edition's board (flat colours with drawn terrain), the same
// board in coloured pencil, or the earlier map on dark brown. A choice kept on this device.
export type Variant = 'board' | 'printed' | 'earth'

export const VARIANTS: Variant[] = ['board', 'printed', 'earth']

// The looks drawn as the whole printed board, with paper cards for the players and states.
export function isPrintedLook(variant: Variant) {
    return variant === 'board' || variant === 'printed'
}

const KEY = 'ur-1830-bc:variant'

function stored(): Variant {
    if (typeof localStorage === 'undefined') return 'board'
    const saved = localStorage.getItem(KEY)
    return VARIANTS.find((variant) => variant === saved) ?? 'board'
}

class TableVariant {
    current: Variant = $state(stored())

    set(variant: Variant) {
        this.current = variant
        if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, variant)
    }
}

export const tableVariant = new TableVariant()
