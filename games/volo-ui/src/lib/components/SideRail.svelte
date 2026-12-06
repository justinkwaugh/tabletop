<script lang="ts">
    // The side column folded to a rail: one icon per tab that opens the column at that tab, then the
    // history controls, which scroll on a phone held sideways. As Tak's, tabs first.
    import { HistoryControls, type DefaultTab } from '@tabletop/frontend-components'
    import { UserCircleSolid, ClockSolid, AnnotationSolid } from 'flowbite-svelte-icons'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { onopen }: { onopen: (tab: DefaultTab) => void } = $props()

    const session = getGameSession()
</script>

<div class="volo-rail">
    <button type="button" class="volo-rail-tab" title="Players" onclick={() => onopen('players')}>
        <UserCircleSolid size="md" aria-hidden="true" />
        <span class="sr-only">Players</span>
    </button>
    <button type="button" class="volo-rail-tab" title="History" onclick={() => onopen('history')}>
        <ClockSolid size="md" aria-hidden="true" />
        <span class="sr-only">History</span>
    </button>
    {#if session.chatAvailable}
        <button type="button" class="volo-rail-tab" title="Chat" onclick={() => onopen('chat')}>
            <AnnotationSolid size="md" aria-hidden="true" />
            <span class="sr-only">Chat</span>
            {#if session.hasUnreadMessages}
                <span class="volo-rail-unread"></span>
            {/if}
        </button>
    {/if}
    <span class="volo-rail-rule"></span>
    <HistoryControls
        orientation="vertical"
        enabledColor="text-[#2a2519]"
        disabledColor="text-[#bdb4a0]"
        borderClass="rounded-lg border-2 border-[#cfc7b4]"
        bgClass="rounded-lg bg-[#fbf9f3] shadow-sm"
    />
</div>

<style>
    .volo-rail {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        min-height: 0;
        overflow-y: auto;
    }

    .volo-rail-rule {
        width: 22px;
        height: 1px;
        margin: 4px 0;
        background: var(--volo-panel-edge);
    }

    .volo-rail-tab {
        position: relative;
        display: grid;
        place-items: center;
        flex-shrink: 0;
        width: 36px;
        height: 34px;
        border: 2px solid transparent;
        border-radius: 8px;
        color: var(--volo-table-ink);
    }

    .volo-rail-tab:hover {
        border-color: #b4ac98;
    }

    .volo-rail-unread {
        position: absolute;
        top: 2px;
        right: 2px;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #c81e1e;
    }
</style>
