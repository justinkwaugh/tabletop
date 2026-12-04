<script lang="ts">
    import { Decision } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import { wideTable } from '$lib/utils/tableLayout.svelte.js'
    import TreasuryTrack from './TreasuryTrack.svelte'

    const gameSession = getGameSession()
</script>

<!-- Every turn is one band (plain for a prompt, the railroad's colour while one is in play) plus
     at most one row of choices. A phone keeps the choice of nothing in the band, so the choices
     take one row of small chips. -->
<div class="panel">
    {#if gameSession.expansion}
        {@const expansion = gameSession.expansion}
        {@const style = RAILROAD_STYLE[expansion.railroadId]}
        <div class="band" style:background={style.fill} style:color={style.text}>
            <b class="title">{style.short}</b>
            {#if wideTable.current}
                <span class="kicker">Build track · {expansion.tracksLeft} left</span>
                <span class="figures"
                    >Treasury <b>${expansion.treasury}</b> · Income <b>${expansion.income}</b></span
                >
            {:else}
                <span class="kicker"
                    >Build · {expansion.tracksLeft} left · <b>${expansion.treasury}</b></span
                >
            {/if}
            <button
                type="button"
                class="in-band"
                disabled={!gameSession.canAct}
                onclick={() => gameSession.endExpansion()}>End expansion</button
            >
        </div>
    {:else if gameSession.stagedDecision === Decision.Capitalization}
        <div class="band dark">
            <b class="title">Choose a share to offer</b>
            {#if !wideTable.current}
                <button
                    type="button"
                    class="in-band"
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.capitalize()}>No share</button
                >
            {/if}
        </div>
        <div class="row choices">
            {#each gameSession.shareOffers as offer (offer.railroadId)}
                {@const style = RAILROAD_STYLE[offer.railroadId]}
                <button
                    type="button"
                    class="offer"
                    style:background={style.fill}
                    style:color={style.text}
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.capitalize(offer.railroadId)}
                >
                    <b>{style.short}</b>
                    <span>min ${offer.minimum}</span>
                </button>
            {/each}
            {#if wideTable.current}
                <button
                    type="button"
                    class="plain last"
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.capitalize()}>Offer no share</button
                >
            {/if}
        </div>
    {:else if gameSession.stagedDecision === Decision.Development}
        <div class="band dark">
            <b class="title">{wideTable.current ? 'Choose a hex to develop' : 'Develop a hex'}</b>
            <button
                type="button"
                class="in-band"
                disabled={!gameSession.canAct}
                onclick={() => gameSession.develop()}>Develop nothing</button
            >
        </div>
    {:else if gameSession.stagedDecision === Decision.Expansion}
        <div class="band dark">
            <b class="title"
                >{wideTable.current ? 'Choose a railroad to build' : 'Build a railroad'}</b
            >
            {#if !wideTable.current}
                <button
                    type="button"
                    class="in-band"
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.expand()}>Build nothing</button
                >
            {/if}
        </div>
        <div class="row choices">
            {#each gameSession.expandChoices as choice (choice.railroadId)}
                {@const style = RAILROAD_STYLE[choice.railroadId]}
                <button
                    type="button"
                    class="railroad"
                    style:background={style.fill}
                    style:color={style.text}
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.expand(choice.railroadId)}
                >
                    <b>{style.short}</b>
                    <TreasuryTrack
                        treasury={choice.treasury}
                        track={choice.cubesLeft}
                        slash={wideTable.current}
                    />
                </button>
            {/each}
            {#if wideTable.current}
                <button
                    type="button"
                    class="plain last"
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.expand()}>Build nothing</button
                >
            {/if}
        </div>
    {/if}
</div>

<style>
    .band {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        align-items: center;
        min-height: 44px;
        padding: 6px 14px;
    }

    /* A plain heading line on the panel, not a dark band. */
    .band.dark {
        color: var(--wc-ink);
    }

    .title {
        font-size: 17px;
        font-weight: 650;
    }

    /* A railroad's band: the build's figures in the band's text colour, a little lighter. */
    .kicker,
    .figures {
        font-size: 14px;
        font-weight: 500;
        opacity: 0.85;
    }

    .figures {
        margin-left: auto;
    }

    .figures b {
        font-size: 15px;
    }

    .figures + .in-band {
        margin-left: 0;
    }

    button {
        min-height: 38px;
        border-radius: var(--wc-radius);
        font-weight: 600;
    }

    /* While a save is in flight, until the table can take the next choice. */
    button:disabled {
        border-color: var(--wc-line);
        background: var(--wc-disabled-fill);
        color: var(--wc-disabled);
        cursor: default;
    }

    .in-band {
        margin-left: auto;
        padding: 0 14px;
        border: 1px solid var(--wc-edge);
        background: var(--wc-button);
        color: var(--wc-ink);
        font-size: 15px;
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: stretch;
        padding: 0 14px 12px;
    }

    .plain {
        padding: 0 16px;
        border: 1px solid var(--wc-edge);
        background: var(--wc-button);
        color: var(--wc-ink);
        font-size: 15px;
    }

    .plain:enabled:hover,
    .in-band:enabled:hover {
        border-color: var(--wc-ink);
    }

    /* A share or a railroad: a solid button in the railroad's colour. */
    .offer,
    .railroad {
        display: inline-flex;
        gap: 8px;
        align-items: baseline;
        padding: 8px 16px;
        border: 0;
        font-size: 14px;
        font-weight: 500;
    }

    .offer b,
    .railroad b {
        font-size: 16px;
        font-weight: 700;
    }

    /* Phones: one line of band, the choice of nothing in it; the choices one row of
       small two-line chips, five to the row at 375 px. */
    @media (max-width: 639px) {
        .band {
            gap: 4px 8px;
            min-height: 40px;
            padding: 4px 6px 4px 10px;
        }

        .title {
            font-size: 15px;
        }

        .kicker {
            font-size: 13px;
            white-space: nowrap;
        }

        .kicker b {
            font-weight: 700;
        }

        /* Every target at least 34 px tall on a phone. */
        button {
            min-height: 34px;
        }

        .in-band {
            padding: 0 10px;
            font-size: 13px;
        }

        .row {
            padding: 0 6px 6px;
        }

        .choices {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(58px, 1fr));
            gap: 5px;
        }

        .offer,
        .railroad {
            flex-direction: column;
            gap: 1px;
            align-items: center;
            justify-content: center;
            min-height: 40px;
            padding: 3px 1px;
            font-size: 10.5px;
            line-height: 1.1;
            white-space: nowrap;
        }

        .offer b,
        .railroad b {
            font-size: 13.5px;
        }

        /* A phone's chip has no slash (TreasuryTrack's `slash`) and a smaller locomotive, so two
           two-digit figures fit. */
        .railroad :global(.loco) {
            width: 13px;
            height: 8.7px;
        }

        .railroad :global(.treasury-track) {
            gap: 4px;
        }
    }
</style>
