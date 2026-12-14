<script lang="ts">
    import { RestartTurnConfirm } from '@tabletop/frontend-components'
    import type { TurnRestart } from '../session/turnRestart.js'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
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

<RestartTurnConfirm
    {id}
    {anchor}
    {question}
    detail="Undoes {undone}."
    width={260}
    disabled={session.busy || session.updatingVisibleState}
    onconfirm={() => void session.restartTurn()}
    bind:open
    --header-popover-border="1px solid var(--rail-border, #b8a995)"
    --header-popover-surface="var(--rail-surface-raised, #fffaf3)"
    --header-popover-text="var(--rail-text, #5e4937)"
    --header-popover-shadow="0 6px 18px var(--rail-shadow, #00000033)"
    --header-popover-size="12.5px"
    --header-popover-hover="var(--rail-hover, #ffffff66)"
    --header-popover-focus="var(--rail-focus, #9e7752)"
    --header-popover-button-padding="5px 9px"
    --header-popover-button-radius="4px"
    --header-popover-button-size="11px"
    --header-popover-button-weight="inherit"
    --header-popover-button-spacing="0.08em"
    --header-popover-button-transform="uppercase"
    --header-popover-solid="var(--rail-solid, #695543)"
    --header-popover-solid-text="var(--rail-solid-text, #fffaf3)"
/>
