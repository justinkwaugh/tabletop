<script lang="ts">
    import { RestartTurnConfirm } from '@tabletop/frontend-components'
    import type { TurnRestart } from '../session/turnRestart.js'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import './headerPopoverTheme.css'
    // Rendered outside the turn header, so the header's turn-attention colours stay off the panel.
    let {
        session,
        restart,
        id,
        anchor,
        open = $bindable(false)
    }: {
        session: EighteenXXSessionView
        restart: TurnRestart
        id: string
        anchor: HTMLElement | undefined
        open?: boolean
    } = $props()
    const own = $derived(restart.target.playerId === session.myPlayer?.id)
    const actor = $derived(own ? 'your' : `${session.getPlayerName(restart.target.playerId)}'s`)
    const question = $derived(
        `Restart ${restart.companyId ? `${session.companyName(restart.companyId)}'s` : actor} turn?`
    )
    const undone = $derived(
        restart.undoneCount === 1
            ? `${actor} last action`
            : `${actor} last ${restart.undoneCount} actions`
    )
</script>

<div class="header-popover-theme">
    <RestartTurnConfirm
        {id}
        {anchor}
        {question}
        detail="Undoes {undone}."
        width={260}
        disabled={session.busy || session.updatingVisibleState}
        onconfirm={() => void session.restartTurn()}
        bind:open
    />
</div>
