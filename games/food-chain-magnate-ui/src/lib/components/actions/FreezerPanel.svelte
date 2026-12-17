<script lang="ts">
    import { FREEZER_SIZE, GOOD_NAMES, goodsTotal } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { GOOD_STICKER_ART } from '$lib/utils/art.js'
    import Snowflake from '../Snowflake.svelte'

    const session = getGameSession()
    const items = $derived(session.freezerItems)
    const over = $derived(session.overFreezer)
    const held = $derived(goodsTotal(session.kept))
    const out = $derived(items.length - held)
    const problem = $derived(over > 0 ? undefined : session.freezerProblem)
</script>

<div class="fc-panel">
    <p class="fc-prompt">
        {#if over > 0}
            The freezer keeps {FREEZER_SIZE} items. You have {over} too many: choose what to throw away.
        {:else if problem}
            {problem}. Choose what to throw away.
        {:else}
            It all fits. Choose anything you would rather throw away.
        {/if}
    </p>
    <div class="chest">
        <h3 class="fc-label">
            <Snowflake />
            Freezer
            <span class="fc-meter" class:full={over === 0} class:over={over > 0}>
                {held} of {FREEZER_SIZE}
            </span>
        </h3>
        <div class="items">
            {#each items as item (item.key)}
                <button
                    type="button"
                    class="item"
                    class:thrown={item.thrown}
                    aria-pressed={item.thrown}
                    aria-label="{item.thrown ? 'Keep' : 'Throw away'} a {GOOD_NAMES[item.good]}"
                    disabled={!session.canAct}
                    onclick={() => session.toggleThrown(item.key)}
                >
                    <img src={GOOD_STICKER_ART[item.good]} alt="" draggable="false" />
                    {#if item.thrown}
                        <svg class="strike" viewBox="0 0 10 10" aria-hidden="true">
                            <path d="M1 1L9 9M9 1L1 9"></path>
                        </svg>
                    {/if}
                </button>
            {/each}
        </div>
    </div>
    <div class="fc-row foot">
        <button
            type="button"
            class="fc-button"
            disabled={!session.canAct || session.freezerProblem !== undefined}
            onclick={() => session.storeGoods()}>Close the freezer</button
        >
        {#if out > 0}
            <span class="fc-soft aside">
                {out} thrown away. Choose a crossed-out item to keep it after all.
            </span>
        {/if}
    </div>
</div>

<style>
    .chest {
        align-self: flex-start;
        max-width: 100%;
        padding: 8px 10px 8px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 9px;
        background: #d3e8ef;
    }
    h3 {
        display: flex;
        align-items: center;
        gap: 7px;
        margin: 0 2px 4px;
        color: var(--fc-ink);
    }
    .items {
        display: flex;
        flex-wrap: wrap;
    }
    .item {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 44px;
        padding: 0;
        border: 0;
        background: none;
        cursor: pointer;
    }
    .item:disabled {
        cursor: default;
    }
    .item img {
        max-width: 38px;
        max-height: 38px;
    }
    .item.thrown img {
        opacity: 0.38;
    }
    .strike {
        position: absolute;
        inset: 11px;
        width: 22px;
        height: 22px;
        pointer-events: none;
    }
    .strike path {
        stroke: var(--fc-red);
        stroke-width: 2px;
        stroke-linecap: round;
        fill: none;
    }
    .foot {
        padding-top: 9px;
        border-top: 1.5px dashed var(--fc-paper-edge);
    }
    .aside {
        font-size: 14px;
    }
</style>
