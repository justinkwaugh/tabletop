<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { UndoList } from '@tabletop/frontend-components'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import { ActionListPopoverWidth } from './headerPopover.js'
    import './headerPopoverTheme.css'
    import type { TitleActionDescription } from './historyDescription.js'
    import { describeActionRow } from './replayDescription.js'
    import StepActor from './StepActor.svelte'

    // Rendered outside the turn header, so the header's turn-attention colours stay off the panel.
    let {
        session,
        targets,
        describeAction,
        id,
        anchor,
        disabled,
        onclose
    }: {
        session: EighteenXXSessionView
        targets: readonly GameAction[]
        describeAction?: TitleActionDescription
        id: string
        anchor: HTMLElement | undefined
        disabled: boolean
        onclose: () => void
    } = $props()

    function undoes(count: number | undefined): string {
        if (count === undefined) return 'Click an action to undo through it'
        return count === 1 ? 'Undoes 1 action' : `Undoes ${count} actions`
    }
</script>

<div class="header-popover-theme action-list">
    <UndoList
        {targets}
        {id}
        {anchor}
        {onclose}
        {disabled}
        heading="Undo actions"
        hint={undoes}
        width={ActionListPopoverWidth}
    >
        {#snippet step(action, named)}
            {@const display = describeActionRow(session, action, describeAction)}
            <span class="row">
                <span class="body">
                    {#if named && action.playerId}
                        <StepActor {session} playerId={action.playerId} />
                    {/if}
                    <span class="text">{display.text}</span>
                    {#if display.detail}
                        <span class="detail">{display.detail}</span>
                    {/if}
                </span>
                {#if display.price}
                    <span class="price">{display.price.amount}</span>
                {/if}
            </span>
        {/snippet}
    </UndoList>
</div>

<style>
    .row {
        display: flex;
        align-items: baseline;
        gap: 7px;
        font-variant-numeric: tabular-nums;
    }
    .body {
        display: flex;
        flex: 1 1 auto;
        min-width: 0;
        flex-direction: column;
        gap: 1px;
    }
    .text {
        overflow-wrap: anywhere;
    }
    .detail {
        font-size: 11px;
        color: var(--rail-muted, #786550);
    }
    .price {
        flex-shrink: 0;
        font-weight: 600;
        white-space: nowrap;
    }
</style>
