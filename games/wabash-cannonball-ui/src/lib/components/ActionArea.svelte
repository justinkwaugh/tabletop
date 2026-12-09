<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPanel from './ActionPanel.svelte'
    import DividendsPanel from './DividendsPanel.svelte'
    import AuctionPanel from './AuctionPanel.svelte'
    import GameEndPanel from './GameEndPanel.svelte'
    import HistoryStep from './HistoryStep.svelte'
    import WaitingView from './WaitingView.svelte'

    const gameSession = getGameSession()

    const acting = $derived(gameSession.choosingDecision || gameSession.expanding)
    const ended = $derived(
        gameSession.gameState.result !== undefined || gameSession.gameCall !== undefined
    )
</script>

{#if gameSession.isViewingHistory}
    <HistoryStep />
{:else if ended}
    <GameEndPanel />
{:else if gameSession.pendingDividends}
    <DividendsPanel action={gameSession.pendingDividends} />
{:else if gameSession.auction}
    <AuctionPanel auction={gameSession.auction} />
{:else if acting}
    <ActionPanel />
{:else}
    <WaitingView />
{/if}
