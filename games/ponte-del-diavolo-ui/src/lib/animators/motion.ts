import type { TransitionKind } from '@tabletop/frontend-components'

// The steps the animators move: a page load, a switch of view or an edit shows the board and
// cards as they are, unmoved.
export const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'reconciliation',
    'undo',
    'history',
    'exploration'
])

// A step without an action, or one setting the board right with the server (a move that raced
// another, a submit or Undo rolled back, a resync), moves straight to where it ends within QUICK
// seconds.
export const QUICK = 0.18

export function isQuick(kind: TransitionKind, action: unknown): boolean {
    return action === undefined || kind === 'reconciliation'
}
