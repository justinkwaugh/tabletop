<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Deal from '../Deal.svelte'
    import Dealings from '../Dealings.svelte'
    import Offers from '../Offers.svelte'
    import Palette from '../Palette.svelte'
    import SaintChoice from '../SaintChoice.svelte'

    const session = getGameSession()
    const { city, market } = session

    const page = $derived.by(() => {
        if (city.choosesSaint) return 'saints'
        return market.isDealing ? 'deal' : session.shelf
    })
</script>

{#key page}
    <div class="shelf" class:aq-on-table={page !== 'saints'}>
        {#if page === 'deal'}
            <Deal />
        {:else if page === 'saints'}
            <SaintChoice />
        {:else if page === 'trade'}
            <Offers />
            <Dealings />
        {:else}
            <Palette dealings={false} />
        {/if}
    </div>
{/key}

<style>
    .shelf {
        height: 100%;
        padding: 8px 8px 12px;
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
        scrollbar-color: var(--aq-rule) transparent;
        color: var(--aq-ink);
        background: var(--aq-paper);
    }

    .shelf.aq-on-table {
        padding-top: 0;
        background: var(--aq-list-ground);
    }
</style>
