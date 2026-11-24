<script lang="ts">
    import { SHARES_PER_RAILROAD, type RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ledgerView } from '$lib/utils/ledgers.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import ShareCertificate from './ShareCertificate.svelte'
    import Stamp from './Stamp.svelte'

    let {
        railroadId,
        selected = false,
        choice
    }: {
        railroadId: RailroadId
        selected?: boolean
        choice?: { label: string; onchoose: () => void }
    } = $props()

    const gameSession = getGameSession()

    const STACK_STEP_X = 3
    const STACK_STEP_Y = 2.5

    const style = $derived(RAILROAD_STYLE[railroadId])
    const definition = $derived(railroadDefinition(railroadId))
    // Figures follow the shown state, so a staged first segment shows what it would earn.
    const ledger = $derived(ledgerView(gameSession.shownState, railroadId))
    const treasury = $derived(gameSession.shownState.railroad(railroadId).treasury)
</script>

{#snippet body()}
    <div class="band" style:background={style.fill} style:color={style.text}>
        <span class="short">{definition.shortName}</span>
        <span class="treasury"><small>Treasury</small> ${treasury}</span>
    </div>
    {#if ledger.open}
        <div class="pile">
            {#if ledger.sharesLeft > 0}
                <span
                    class="stack"
                    style:width="{18 + STACK_STEP_X * (SHARES_PER_RAILROAD - 1)}px"
                    style:height="{12 + STACK_STEP_Y * (SHARES_PER_RAILROAD - 1)}px"
                >
                    {#each Array.from({ length: ledger.sharesLeft }, (_, index) => index) as step (step)}
                        <span
                            class="stacked"
                            style:left="{STACK_STEP_X * step}px"
                            style:top="{STACK_STEP_Y * step}px"
                        >
                            <ShareCertificate {railroadId} size="stack" />
                        </span>
                    {/each}
                </span>
                <span class="left">{ledger.sharesLeft} left</span>
            {:else}
                <Stamp label="All sold" />
            {/if}
            {#if ledger.westernBox}
                <span class="western">W {ledger.westernBox}</span>
            {/if}
        </div>
        <div class="rows">
            <div><span>Income</span><b>${ledger.income}</b></div>
            <div><span>Value</span><b>${ledger.value}</b></div>
            {#if ledger.payouts}
                <div><span>Dividend</span><b>${ledger.payouts.dividend}</b></div>
                <div><span>Final payoff</span><b>${ledger.payouts.finalPayoff}</b></div>
            {/if}
        </div>
    {:else}
        <div class="closed">In the initial offering</div>
    {/if}
{/snippet}

{#if choice}
    <button
        type="button"
        class="ledger choosable"
        class:selected
        aria-label={choice.label}
        onclick={choice.onchoose}
    >
        {@render body()}
    </button>
{:else}
    <div class="ledger" class:selected>
        {@render body()}
    </div>
{/if}

<style>
    .ledger {
        display: block;
        width: 100%;
        overflow: hidden;
        border: 1.5px solid var(--pr-line);
        border-radius: 5px;
        background: var(--pr-panel);
        color: var(--pr-ink);
        text-align: left;
    }

    .ledger.choosable {
        border: 2.5px dashed var(--pr-gold);
        background: var(--pr-gold-fill);
        cursor: pointer;
    }

    .ledger.selected {
        border: 3px solid var(--pr-gold);
    }

    .band {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        padding: 3px 7px;
    }

    .short {
        font-weight: 800;
        letter-spacing: 0.06em;
    }

    .treasury {
        font-size: 13px;
        font-weight: 800;
        white-space: nowrap;
    }

    .treasury small {
        font-size: 10px;
        font-weight: 500;
    }

    .pile {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 30px;
        padding: 4px 7px;
    }

    .stack {
        position: relative;
        flex: none;
    }

    .stacked {
        position: absolute;
        line-height: 0;
    }

    .left {
        color: var(--pr-muted);
        font-size: 11.5px;
    }

    .western {
        margin-left: auto;
        border: 1.3px solid var(--pr-ink);
        border-radius: 3px;
        padding: 0 4px;
        font-size: 10.5px;
        font-weight: 800;
    }

    .rows div {
        display: flex;
        justify-content: space-between;
        padding: 1px 7px;
        font-size: 12px;
    }

    .rows div:nth-child(odd) {
        background: var(--pr-pill);
    }

    .rows b {
        font-variant-numeric: tabular-nums;
    }

    .choosable .rows div:nth-child(odd) {
        background: transparent;
    }

    .closed {
        padding: 10px 7px;
        color: var(--pr-muted);
        font-size: 11.5px;
        font-style: italic;
    }
</style>
