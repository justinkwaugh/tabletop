<script lang="ts">
    // The side column folded to a rail: one icon per tab that opens the column at that tab, then the
    // history controls, which scroll on a phone held sideways.
    import { HistoryControls, type DefaultTab } from '@tabletop/frontend-components'
    import { UserCircleSolid, ClockSolid, AnnotationSolid } from 'flowbite-svelte-icons'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { onopen }: { onopen: (tab: DefaultTab) => void } = $props()

    const session = getGameSession()
</script>

<div class="kv-rail">
    <button type="button" class="kv-rail-tab" title="Players" onclick={() => onopen('players')}>
        <UserCircleSolid size="md" aria-hidden="true" />
        <span class="sr-only">Players</span>
    </button>
    <button type="button" class="kv-rail-tab" title="History" onclick={() => onopen('history')}>
        <ClockSolid size="md" aria-hidden="true" />
        <span class="sr-only">History</span>
    </button>
    {#if session.chatAvailable}
        <button type="button" class="kv-rail-tab" title="Chat" onclick={() => onopen('chat')}>
            <AnnotationSolid size="md" aria-hidden="true" />
            <span class="sr-only">Chat</span>
            {#if session.hasUnreadMessages}
                <span class="kv-rail-unread"></span>
            {/if}
        </button>
    {/if}
    <span class="kv-rail-rule"></span>
    <HistoryControls
        orientation="vertical"
        enabledColor="text-(--kv-ink)"
        disabledColor="text-(--kv-control-off)"
        borderClass="rounded-lg border border-(--kv-panel-edge)"
        bgClass="rounded-lg bg-(--kv-panel) shadow-(--kv-panel-shadow)"
    />
</div>

<style>
    .kv-rail {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        min-height: 0;
        overflow-y: auto;
    }

    .kv-rail-rule {
        width: 22px;
        height: 1px;
        margin: 4px 0;
        background: var(--kv-panel-rule);
    }

    .kv-rail-tab {
        position: relative;
        display: grid;
        place-items: center;
        flex-shrink: 0;
        width: 36px;
        height: 34px;
        border: 2px solid transparent;
        border-radius: 8px;
        color: var(--kv-table-ink);
    }

    .kv-rail-tab:hover {
        border-color: rgb(230 225 200 / 0.3);
    }

    .kv-rail-unread {
        position: absolute;
        top: 2px;
        right: 2px;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #c81e1e;
    }
</style>
