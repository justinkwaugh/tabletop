<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { producerName } from '$lib/words/goodWords.js'
    import { emptiedWords } from '$lib/words/prompts.js'
    import PanelFrame from './PanelFrame.svelte'

    const session = getGameSession()
    const { land } = session

    const chosen = $derived(land.harvestOrder.length)
</script>

{#snippet foot()}
    <button
        type="button"
        class="aq-button go wide"
        disabled={session.busy}
        onclick={() => land.keepOrder()}>Keep this order</button
    >
{/snippet}

{#snippet brief()}
    <b>{land.ordered ? producerName(land.ordered.good) : ''}.</b>
    {land.ordered && chosen === 0 ? emptiedWords(land.ordered.kind) : 'The faint numbers follow.'}
{/snippet}

<PanelFrame title="Choose the harvest order" {brief} {foot}>
    <div class="aq-prose">
        <p>
            <b>{land.ordered ? producerName(land.ordered.good) : ''}.</b> Choose its hexes one after
            another. {chosen > 0
                ? 'The faint numbers follow.'
                : 'Until you choose, hexes that only you can use are harvested first.'}
        </p>
        {#if land.ordered}<p>{emptiedWords(land.ordered.kind)}</p>{/if}
        <p>The good under your man is always the last.</p>
    </div>
</PanelFrame>
