<script lang="ts">
    import { Decision } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import { wideTable } from '$lib/utils/tableLayout.svelte.js'
    import DecisionTracks from './DecisionTracks.svelte'

    const gameSession = getGameSession()
</script>

<!-- Every turn is one band (dark for a plain prompt, the railroad's colour while one is in play)
     plus at most one row of choices; a turn with a single button keeps it in the band. -->
<div class="panel">
    {#if gameSession.expansion}
        {@const expansion = gameSession.expansion}
        {@const style = RAILROAD_STYLE[expansion.railroadId]}
        <div class="band" style:background={style.fill} style:color={style.text}>
            <b class="title">{style.short}</b>
            <span class="kicker">Build track · {expansion.tracksLeft} left</span>
            <span class="figures"
                >Treasury <b>${expansion.treasury}</b> · Income <b>${expansion.income}</b></span
            >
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
            <span class="kicker">Capitalization</span>
        </div>
        <div class="row choices offers">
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
            <button
                type="button"
                class="plain last"
                disabled={!gameSession.canAct}
                onclick={() => gameSession.capitalize()}>Offer no share</button
            >
        </div>
    {:else if gameSession.stagedDecision === Decision.Development}
        <div class="band dark">
            <b class="title">{wideTable.current ? 'Choose a hex to develop' : 'Develop a hex'}</b>
            {#if wideTable.current}
                <span class="kicker">Development</span>
            {/if}
            <button
                type="button"
                class="in-band"
                disabled={!gameSession.canAct}
                onclick={() => gameSession.develop()}>Develop nothing</button
            >
        </div>
    {:else if gameSession.stagedDecision === Decision.Expansion}
        <div class="band dark">
            <b class="title">Choose a railroad to build</b>
            <span class="kicker">Expansion</span>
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
                    <span
                        >{wideTable.current ? 'Treasury ' : ''}${choice.treasury} · {choice.cubesLeft}
                        track</span
                    >
                </button>
            {/each}
            <button
                type="button"
                class="plain last"
                disabled={!gameSession.canAct}
                onclick={() => gameSession.expand()}>Build nothing</button
            >
        </div>
    {:else if gameSession.choosingDecision}
        <div class="band dark">
            <b class="title">Pick an Action</b>
        </div>
        <DecisionTracks />
    {/if}
</div>

<style>
    .band {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 10px;
        align-items: center;
        min-height: 36px;
        padding: 5px 14px;
    }

    .band.dark {
        background: var(--wc-ink);
        color: var(--wc-panel);
    }

    .title {
        font-family: var(--wc-font-display);
        font-size: 17px;
        font-weight: 700;
        letter-spacing: 0.04em;
    }

    .kicker {
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
    }

    .figures {
        margin-left: auto;
        font-size: 13px;
    }

    .figures b {
        font-family: var(--wc-font-display);
        font-size: 14px;
    }

    .figures + .in-band {
        margin-left: 0;
    }

    button {
        min-height: 34px;
        border-radius: 2px;
        font-weight: 700;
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
        border: 1.5px solid var(--wc-panel);
        background: var(--wc-panel);
        color: var(--wc-ink);
        font-size: 14px;
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: stretch;
        padding: 8px 14px;
    }

    .plain {
        padding: 0 14px;
        border: 1.5px solid var(--wc-rule);
        background: var(--wc-panel);
        color: var(--wc-ink);
        font-size: 15px;
    }

    /* A share or a railroad: a solid button in the railroad's colour. */
    .offer,
    .railroad {
        display: inline-flex;
        gap: 8px;
        align-items: baseline;
        padding: 8px 14px;
        border: 1.5px solid var(--wc-rule);
        font-size: 13px;
        font-weight: 700;
    }

    .offer b,
    .railroad b {
        font-family: var(--wc-font-display);
        font-size: 15px;
        font-weight: 700;
    }

    /* Phones: choices two by two (Capitalization's shares three to a row), the plain choice full
       width; the figures on a second line. */
    @media (max-width: 639px) {
        .band {
            gap: 4px 8px;
            padding: 5px 10px;
        }

        .title {
            font-size: 15px;
            letter-spacing: 0;
        }

        .figures {
            order: 1;
            flex-basis: 100%;
            margin-left: 0;
        }

        .row {
            padding: 8px 10px;
        }

        .kicker {
            font-size: 10px;
            letter-spacing: 0.04em;
        }

        .in-band {
            padding: 0 8px;
            font-size: 13px;
        }

        .choices {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .offer,
        .railroad {
            gap: 6px;
            justify-content: center;
            padding: 8px 6px;
            font-size: 12.5px;
        }

        .last {
            grid-column: 1 / -1;
            min-height: 40px;
        }

        /* Capitalization: the shares three to a row, each its railroad over its minimum, then
           the full-width Offer no share; every button 38 px tall, the gaps 6 px. Five shares,
           the most the game offers, take two rows, so the box is no taller than an opening
           auction's and the map's frame keeps its height. */
        .offers {
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 6px;
        }

        .offers .offer {
            flex-direction: column;
            gap: 0;
            align-items: center;
            min-height: 38px;
            padding: 2px 4px;
            line-height: 1.15;
        }

        .offers .last {
            min-height: 38px;
        }
    }
</style>
