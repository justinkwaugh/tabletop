<script lang="ts">
    import { HistoryControls, type DefaultTab } from '@tabletop/frontend-components'
    import { UserCircleSolid, ClockSolid, AnnotationSolid } from 'flowbite-svelte-icons'
    import { lineColors } from '$lib/board/palette.js'
    import { signed } from '$lib/model/signed.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { onopen }: { onopen: (tab: DefaultTab) => void } = $props()

    const session = getGameSession()
</script>

<div class="sc-rail">
    {#each session.gameState.players as { playerId, color } (playerId)}
        {@const total = session.score(playerId).total}
        <button
            type="button"
            class="sc-rail-total"
            class:active={session.gameState.activePlayerIds.includes(playerId)}
            style:background={lineColors(color).line}
            title={session.getPlayerName(playerId)}
            aria-label={`${session.getPlayerName(playerId)}: ${total} points. Show the players`}
            onclick={() => onopen('players')}>{signed(total)}</button
        >
    {/each}
    <button type="button" class="sc-rail-tab" title="Players" onclick={() => onopen('players')}>
        <UserCircleSolid size="md" aria-hidden="true" />
        <span class="sr-only">Players</span>
    </button>
    <button type="button" class="sc-rail-tab" title="History" onclick={() => onopen('history')}>
        <ClockSolid size="md" aria-hidden="true" />
        <span class="sr-only">History</span>
    </button>
    {#if session.chatAvailable}
        <button type="button" class="sc-rail-tab" title="Chat" onclick={() => onopen('chat')}>
            <AnnotationSolid size="md" aria-hidden="true" />
            <span class="sr-only">Chat</span>
            {#if session.hasUnreadMessages}
                <span class="sc-rail-unread"></span>
            {/if}
        </button>
    {/if}
    <span class="sc-rail-rule"></span>
    <HistoryControls
        orientation="vertical"
        enabledColor="text-(--sc-ink)"
        disabledColor="text-(--sc-control-off)"
        borderClass="rounded-lg"
        bgClass="bg-(--sc-panel) shadow-(--sc-control-shadow)"
    />
</div>

<style>
    .sc-rail {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        min-height: 0;
        padding-top: 3px;
        overflow-y: auto;
    }

    .sc-rail-rule {
        width: 22px;
        height: 1px;
        margin: 4px 0;
        background: var(--sc-panel-rule);
    }

    .sc-rail-total {
        flex-shrink: 0;
        width: 40px;
        height: 28px;
        border-radius: 6px;
        color: #fff;
        font: 400 17px / 1 var(--sc-display);
    }

    .sc-rail-total.active {
        box-shadow: 0 0 0 2px var(--sc-panel);
    }

    .sc-rail-tab {
        position: relative;
        display: grid;
        place-items: center;
        flex-shrink: 0;
        width: 36px;
        height: 34px;
        border: 2px solid transparent;
        border-radius: 8px;
        background: var(--sc-chip);
        color: var(--sc-table-ink);
    }

    .sc-rail-tab:hover {
        border-color: rgb(230 225 200 / 0.3);
    }

    .sc-rail-unread {
        position: absolute;
        top: 2px;
        right: 2px;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #c81e1e;
    }
</style>
