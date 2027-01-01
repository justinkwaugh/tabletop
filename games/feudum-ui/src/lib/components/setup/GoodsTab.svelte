<script lang="ts">
    import { StartingGoodsChosen } from '@tabletop/feudum'
    import type { StartingGoodsPanel } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import GoodsPips from './GoodsPips.svelte'

    let { panel, phone }: { panel: StartingGoodsPanel; phone: boolean } = $props()

    const gameSession = getGameSession()

    let count = $derived(panel.goods.filter(({ picked }) => picked).length)
</script>

<button
    type="button"
    class="goods-tab"
    class:phone
    aria-label="Open the starting goods"
    data-goods-tab={phone ? 'phone' : 'desk'}
    onclick={() => gameSession.foldStartingGoods(false)}
>
    <span class="title">Starting goods</span>
    <GoodsPips {count} of={StartingGoodsChosen} />
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M3 10 L8 5 L13 10" fill="none" stroke="currentColor" stroke-width="2"></path>
    </svg>
</button>

<style>
    .goods-tab {
        display: inline-flex;
        height: 32px;
        align-items: center;
        gap: 8px;
        padding: 0 10px 0 14px;
        border: 2px solid var(--feudum-parchment-edge);
        border-radius: 12px;
        background: var(--feudum-parchment);
        color: var(--feudum-ink);
        font-size: 19px;
        line-height: 1;
        white-space: nowrap;
    }

    .goods-tab:hover {
        background: var(--feudum-parchment-light);
    }

    .goods-tab.phone {
        position: absolute;
        left: 50%;
        z-index: 25;
        height: 44px;
        transform: translateX(-50%);
    }

    .title {
        font-family: var(--feudum-font-title);
    }

    @container goods-tab (width < 228px) {
        .goods-tab {
            gap: 6px;
            padding: 0 8px 0 10px;
            font-size: 15px;
        }
    }

    @container goods-tab (width < 184px) {
        .title {
            display: none;
        }
    }
</style>
