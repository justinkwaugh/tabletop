<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import StockStrip from '../StockStrip.svelte'
    import CartGoods from './CartGoods.svelte'

    const session = getGameSession()
</script>

<div class="goods">
    {#if session.land.working}<CartGoods />{:else}<StockStrip />{/if}
</div>

<style>
    .goods {
        container: dock / inline-size;
        grid-area: goods;
        min-height: 0;
    }

    @media (height < 480px) and (orientation: landscape) {
        .goods {
            overflow-y: auto;
        }
    }
</style>
