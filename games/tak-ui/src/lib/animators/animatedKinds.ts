import type { TransitionKind } from '@tabletop/frontend-components'

// The transitions the board and the cards play. A page load, a sync with the server, a switch of
// view or an edit shows the table as it is, unmoved.
export const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])
