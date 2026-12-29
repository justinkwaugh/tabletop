<script lang="ts">
    import type { Snippet } from 'svelte'
    import { HistoryControls, type DefaultTab } from '@tabletop/frontend-components'
    import { getTableSession } from '../model/tableContext.svelte.js'

    // The players' column folded to a rail, as on a phone held sideways: each colour's small card,
    // which opens the column at the players, the other tabs' icons, and the history controls.
    let {
        players,
        onopen
    }: { players: Snippet<[onopen: () => void]>; onopen: (tab: DefaultTab) => void } = $props()

    const session = getTableSession()
</script>

<div class="rail">
    {@render players(() => onopen('players'))}
    <div class="tabs">
        <button
            type="button"
            title="History"
            aria-label="History"
            onclick={() => onopen('history')}
        >
            <svg viewBox="0 0 20 20" aria-hidden="true"
                ><circle cx="10" cy="10" r="8"></circle><path d="M10 5.5V10l3 2"></path></svg
            >
        </button>
        {#if session.chatAvailable}
            <button type="button" title="Chat" aria-label="Chat" onclick={() => onopen('chat')}>
                <svg viewBox="0 0 20 20" aria-hidden="true"
                    ><path d="M2 3.5h16v11H10l-4 3.5v-3.5H2z"></path></svg
                >
                {#if session.hasUnreadMessages}<span class="unread"></span>{/if}
            </button>
        {/if}
    </div>
    <HistoryControls
        orientation="vertical"
        enabledColor="text-(--ct-ink)"
        disabledColor="text-(--ct-control-off)"
        borderClass="rounded-lg border border-(--ct-panel-edge)"
        bgClass="rounded-lg bg-(--ct-panel)"
    />
</div>

<style>
    .rail {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-height: 0;
        overflow: hidden auto;
        scrollbar-width: none;
    }

    .rail > :global(*) {
        flex-shrink: 0;
    }

    .rail :global(.strip) {
        flex-direction: column;
        gap: 5px;
        padding: 1px;
    }

    /* A score and a hand, the stash left to the full cards. */
    .rail :global(.small-card) {
        flex: none;
        width: 100%;
        height: 40px;
    }

    /* Room for the mark of what it is alert to. */
    .rail :global(.small-card.alert) {
        height: 58px;
    }

    .rail :global(.stash) {
        display: none;
    }

    .rail :global(.standing) {
        flex-direction: column;
        gap: 2px;
        font-size: 12px;
    }

    .rail :global(.score) {
        font-size: 17px;
    }

    .tabs {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        color: var(--ct-table-ink);
    }

    .tabs button {
        position: relative;
        display: grid;
        place-items: center;
        width: 40px;
        height: 32px;
        border-radius: 8px;
    }

    .tabs svg {
        width: 20px;
        height: 20px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .unread {
        position: absolute;
        top: 3px;
        right: 5px;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #dc2626;
    }
</style>
