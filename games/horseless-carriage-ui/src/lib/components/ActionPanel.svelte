<script lang="ts">
    import CardsPanel from '$lib/cards/CardsPanel.svelte'
    import BuildPanel from '$lib/factory/BuildPanel.svelte'
    import VisitPanel from '$lib/factory/VisitPanel.svelte'
    import FocusPanel from '$lib/focus/FocusPanel.svelte'
    import SellPanel from '$lib/market/SellPanel.svelte'
    import InterludePanel from '$lib/interludes/InterludePanel.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ResearchPanel from '$lib/research/ResearchPanel.svelte'
    import EndPanel from './EndPanel.svelte'
    import WaitingPanel from './WaitingPanel.svelte'

    const session = getGameSession()
    const { works, research, focus, sales, cards, interludes } = session
</script>

{#if interludes.current}
    <InterludePanel interlude={interludes.current} />
{:else if session.isVisiting}
    <VisitPanel />
{:else if session.gameState.result && !session.isViewingHistory}
    <EndPanel />
{:else if works.building}
    <BuildPanel />
{:else if research.researching}
    <ResearchPanel />
{:else if focus.open && !session.isViewingHistory}
    <FocusPanel />
{:else if sales.selling}
    <SellPanel />
{:else if cards.playing}
    <CardsPanel />
{:else}
    <WaitingPanel />
{/if}
