import { flushSync } from 'svelte'
import type { ActionBlock, ActionPanelView, ActionRow, LineRole } from '$lib/model/actionPanel.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'

export function linesOf(view: ActionPanelView, role?: LineRole): readonly string[] {
    return view.blocks.flatMap((block) =>
        block.kind === 'line' && (!role || block.role === role) ? [block.text] : []
    )
}

export function rowsOf(view: ActionPanelView, name?: string): readonly ActionRow[] {
    return view.blocks.flatMap((block) =>
        block.kind === 'rows' && (!name || block.name === name) ? block.rows : []
    )
}

export function rowLabels(view: ActionPanelView, name?: string): readonly string[] {
    return rowsOf(view, name).map(({ choice }) => choice.label)
}

export function blockOf<K extends ActionBlock['kind']>(
    view: ActionPanelView,
    kind: K
): Extract<ActionBlock, { kind: K }> | undefined {
    return view.blocks.find(
        (block): block is Extract<ActionBlock, { kind: K }> => block.kind === kind
    )
}

export function primariesOf(
    view: ActionPanelView
): readonly Extract<ActionBlock, { kind: 'primary' }>[] {
    return view.blocks.filter(
        (block): block is Extract<ActionBlock, { kind: 'primary' }> => block.kind === 'primary'
    )
}

export function primaryLabels(view: ActionPanelView): readonly string[] {
    return primariesOf(view).map(({ label }) => label)
}

export function primaryNamed(
    view: ActionPanelView,
    label: string | RegExp
): Extract<ActionBlock, { kind: 'primary' }> {
    const found = primariesOf(view).find((primary) =>
        typeof label === 'string' ? primary.label === label : label.test(primary.label)
    )
    if (!found) {
        throw new Error(`No primary ${label} in ${primaryLabels(view).join(' | ')}`)
    }
    return found
}

export function cardRows(session: Pick<FeudumGameSession, 'bottomHand'>) {
    return session.bottomHand?.playing ? session.bottomHand.cards : []
}

export async function pressCard(session: FeudumGameSession, kind: string): Promise<void> {
    // A lone card is picked for the seat (an auto stage): it stands in the slot, not the hand.
    if (session.turn.card === kind) {
        return
    }
    const card = cardRows(session).find((row) => row.kind === kind)
    if (!card) {
        throw new Error(`No card ${kind}`)
    }
    await session.playFromHand(card.kind)
    flushSync()
}
