<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Sheet from '../Sheet.svelte'
    import MarketBoard from './MarketBoard.svelte'

    const session = getGameSession()
</script>

{#if session.marketOpen}
    <Sheet
        title="Market"
        width={440}
        testid="pp-market-dialog"
        onclose={() => (session.marketOpen = false)}
    >
        <MarketBoard />
    </Sheet>
{/if}
