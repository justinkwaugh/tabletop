<script lang="ts">
    import { cardDefinition, cardName, isTopple } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { modeArt } from '$lib/utils/art.js'

    let { cardId, live = false }: { cardId: number; live?: boolean } = $props()

    const session = getGameSession()
    const mode = $derived(isTopple(cardId) ? undefined : cardDefinition(cardId).mode)
</script>

{#snippet named()}{#if mode}<img src={modeArt(mode)} alt="" />{/if}{cardName(cardId)}{/snippet}

{#if live}<button type="button" class="card" onclick={() => (session.sheetCardId = cardId)}
        >{@render named()}</button
    >{:else}<span class="card">{@render named()}</span>{/if}

<style>
    .card {
        display: inline;
        padding: 0;
        font: inherit;
        font-weight: 700;
        color: inherit;
        text-align: left;
    }
    button {
        cursor: pointer;
    }
    button:hover {
        text-decoration: underline;
        text-underline-offset: 2px;
    }
    img {
        display: inline-block;
        width: 15px;
        height: 15px;
        margin-right: 3px;
        vertical-align: -0.18em;
    }
</style>
