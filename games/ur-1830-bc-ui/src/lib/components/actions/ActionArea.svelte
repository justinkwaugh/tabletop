<script lang="ts">
    import { MachineState } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPanel from './ActionPanel.svelte'
    import GameEndPanel from './GameEndPanel.svelte'
    import WaitingView from './WaitingView.svelte'

    const session = getGameSession()

    const shownStep = $derived(session.historyStep?.text)
</script>

<!-- The scribe's tablet: what to decide now, or what the table waits on. -->
{#if session.isViewingHistory}
    <p class="history">{shownStep ?? 'The game begins.'}</p>
{:else if session.gameState.result || session.gameState.machineState === MachineState.EndOfGame || session.gameCall}
    <GameEndPanel />
{:else if session.isMyTurn}
    <ActionPanel />
{:else}
    <WaitingView />
{/if}

<style>
    .history {
        margin: 0;
        padding: 10px 14px;
        color: var(--ur-bitumen);
        text-align: center;
    }
</style>
