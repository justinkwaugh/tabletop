<script lang="ts">
    import { RailroadId } from '@tabletop/wabash-cannonball'
    import { LedgerMark } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ledgerView } from '$lib/utils/ledgers.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { railroadId }: { railroadId: RailroadId } = $props()

    const gameSession = getGameSession()

    const style = $derived(RAILROAD_STYLE[railroadId])
    const ledger = $derived(ledgerView(gameSession.gameState, railroadId))
    const mark = $derived(gameSession.ledgerMarks.get(railroadId))
    const emptySlots = $derived(Array.from({ length: ledger.unsold }, (_, index) => index))
</script>

<div
    class="ledger"
    class:closed={!ledger.open}
    class:auctioned={mark === LedgerMark.Auctioned}
    class:selectable={mark === LedgerMark.Selectable}
    class:building={mark === LedgerMark.Building}
    data-railroad={railroadId}
>
    <div class="band" style:background={style.fill} style:color={style.text}>
        <span class="short">{style.short}</span>
        <span class="treasury">Treasury ${ledger.treasury}</span>
    </div>
    {#if ledger.open}
        <div class="row">
            <span>Income <b>${ledger.income}</b></span>
            <span
                >Dividend <b>{ledger.dividend === undefined ? '—' : `$${ledger.dividend}`}</b></span
            >
        </div>
    {:else}
        <div class="row muted">Not open</div>
    {/if}
    <div class="row">
        <span class="slots">
            {#each ledger.ownerIds as ownerId, index (index)}
                <span
                    class="owner"
                    style:background={gameSession.colors.getPlayerBgColorValue(ownerId)}
                    style:color={gameSession.colors.getPlayerTextColorValue(ownerId)}
                    >{gameSession.playerInitial(ownerId)}</span
                >
            {/each}
            {#each emptySlots as slot (slot)}
                <span class="owner empty"></span>
            {/each}
        </span>
        {#if ledger.open}
            <span class="left">{ledger.unsold > 0 ? `${ledger.unsold} left` : 'All sold'}</span>
        {/if}
    </div>
    {#if ledger.open}
        <div class="row">
            <span>Cubes left</span>
            <span class="cubes"
                ><span class="mini" style:background={style.fill}></span><b>{ledger.cubesLeft}</b
                ></span
            >
        </div>
    {/if}
</div>

<style>
    .ledger {
        overflow: hidden;
        border: 1.5px solid var(--wc-line);
        border-radius: 8px;
        background: var(--wc-panel);
        font-size: 13px;
    }

    .ledger.auctioned {
        border: 3px solid var(--wc-gold);
    }

    .ledger.selectable {
        border: 2px dashed var(--wc-gold);
        background: var(--wc-gold-fill);
    }

    .ledger.building {
        border: 2.5px solid var(--wc-ink);
    }

    .band {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        padding: 3px 8px;
        font-weight: 800;
    }

    .short {
        font-size: 15px;
    }

    .treasury {
        font-size: 12px;
        font-weight: 600;
    }

    .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        min-height: 22px;
        padding: 0 8px;
        color: var(--wc-ink-soft);
    }

    .row b {
        color: var(--wc-ink);
    }

    .muted,
    .closed .row {
        color: var(--wc-disabled);
    }

    .slots {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 3px;
    }

    .owner {
        display: inline-grid;
        place-items: center;
        width: 16px;
        height: 16px;
        border: 1px solid var(--wc-ink);
        border-radius: 3px;
        font-size: 10px;
        font-weight: 800;
    }

    .owner.empty {
        border: 1.5px dashed var(--wc-disabled);
        background: var(--wc-panel);
    }

    .left {
        font-size: 12px;
    }

    .cubes {
        display: inline-flex;
        gap: 5px;
        align-items: center;
    }

    .mini {
        width: 10px;
        height: 10px;
        border: 1px solid var(--wc-ink);
        border-radius: 1.5px;
    }
</style>
