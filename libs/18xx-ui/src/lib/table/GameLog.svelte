<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { GameAction } from '@tabletop/common'
    import { ChatComposer } from '@tabletop/frontend-components'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import type { TableHistory } from './tableHistory.svelte.js'
    import HistoryLines from './HistoryLines.svelte'
    let {
        session,
        history,
        setup,
        onPreviewMap
    }: {
        session: EighteenXXSessionView
        history: TableHistory
        setup?: Snippet
        onPreviewMap: (action: GameAction) => void
    } = $props()
    const messages = $derived(
        (session.currentGameChat?.messages ?? []).toSorted(
            (a, b) => a.timestamp.getTime() - b.timestamp.getTime()
        )
    )
    let lines: HistoryLines | undefined = $state()
    function markRead() {
        const newest = messages.at(-1)
        if (newest && session.hasUnreadMessages) session.advanceChatReadPosition(newest.timestamp)
    }
</script>

<div class="game-log">
    <div class="lines">
        <HistoryLines
            bind:this={lines}
            {session}
            {history}
            {setup}
            {onPreviewMap}
            {messages}
            onEndShown={markRead}
        />
    </div>
    {#if session.chatAvailable}<div class="composer">
            <ChatComposer
                onSend={() => lines?.followEnd()}
                composerTextColor="text-[var(--rail-text,#4b4239)]"
                inputBgColor="bg-[var(--rail-surface,#faf7f2)]"
                inputBorderColor="border-[var(--rail-border,#b8a995)]"
            />
        </div>{/if}
</div>

<style>
    .game-log {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }
    .lines {
        flex: 1;
        min-height: 0;
    }
    .composer {
        flex: none;
        padding: 6px 8px 8px;
    }
</style>
