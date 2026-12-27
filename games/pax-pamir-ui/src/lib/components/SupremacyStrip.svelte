<script lang="ts">
    import {
        EMPIRE_ADJECTIVES,
        REGIME_NAMES,
        TOPPLES,
        UNIT_OF_MODE,
        topplesGone
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { modeArt } from '$lib/utils/art.js'
    import { MODE_NAMES, UNIT_NAMES } from '$lib/utils/cardText.js'
    import { EMPIRE_COLORS } from '$lib/utils/palette.js'
    import Pictogram from './pieces/Pictogram.svelte'

    // Who would be supreme if a Topple were bought now: the regime, the units it counts for each
    // empire, and the kinds of unit an empire still lacks.
    const session = getGameSession()
    const state = $derived(session.gameState)
    const regime = $derived(state.regime)

    const gone = $derived(topplesGone(state))
</script>

<div class="hold">
    <button
        type="button"
        class="strip"
        data-testid="pp-supremacy"
        aria-haspopup="dialog"
        onclick={() => (session.strengthOpen = true)}
    >
        <span class="regime">
            <img src={modeArt(regime)} alt="" />
            <span class="names">
                <span class="name">{REGIME_NAMES[regime]}</span>
                <span class="counts">counts {UNIT_NAMES[UNIT_OF_MODE[regime]].many}</span>
            </span>
        </span>
        <span class="empires">
            {#each session.strengths as { empire, units, missing, supreme } (empire)}
                <span class="empire" class:supreme style:--empire={EMPIRE_COLORS[empire]}>
                    <Pictogram name={empire} size={23} />
                    <span class="unseen">{EMPIRE_ADJECTIVES[empire]}</span>
                    <span class="units">{units}</span>
                    {#if supreme}
                        <span class="state">supreme</span>
                    {:else if missing.length > 0}
                        <span class="state lacks">
                            <span class="word">lacks</span>
                            {#each missing as mode (mode)}<img
                                    src={modeArt(mode)}
                                    alt={MODE_NAMES[mode]}
                                />{/each}
                        </span>
                    {/if}
                </span>
            {/each}
        </span>
        <span class="topples" aria-label="{gone} of {TOPPLES.length} Topples so far">
            {#each { length: TOPPLES.length }, index (index)}
                {@const found = session.toppleEnds[index]?.empire}
                <svg viewBox="0 0 16 11" width="15" height="10.5" aria-hidden="true">
                    <rect
                        x="0.7"
                        y="0.7"
                        width="14.6"
                        height="9.6"
                        class:gone={index < gone}
                        style:fill={found && EMPIRE_COLORS[found]}
                    ></rect>
                </svg>
            {/each}
            <span class="label">Topples</span>
        </span>
    </button>
</div>

<style>
    .hold {
        container-type: inline-size;
        flex-shrink: 0;
    }
    .strip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px 16px;
        width: 100%;
        min-height: 50px;
        padding: 5px 14px;
        border-top: 1px solid var(--pp-edge);
        border-bottom: 1px solid var(--pp-edge);
        background: var(--pp-night);
        color: var(--pp-ivory);
        text-align: left;
        cursor: pointer;
    }
    .strip:hover {
        background: var(--pp-wool);
    }
    .regime {
        display: flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
    }
    .regime img {
        flex-shrink: 0;
        width: 36px;
        height: 36px;
    }
    .names {
        display: flex;
        flex-direction: column;
        line-height: 1.15;
    }
    .name {
        font-family: var(--pp-display);
        font-size: 16px;
        white-space: nowrap;
    }
    .counts {
        font-size: 13.5px;
        color: var(--pp-dim);
    }
    .empires {
        display: flex;
        gap: 6px;
    }
    .empire {
        position: relative;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 3px 9px;
        border-radius: 3px;
        background: var(--empire);
        color: #fff;
    }
    .empire.supreme {
        outline: 2px solid var(--pp-ivory);
        outline-offset: 1px;
    }
    .units {
        font-family: var(--pp-display);
        font-size: 20px;
        line-height: 1;
        font-variant-numeric: lining-nums;
    }
    .state {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        font-size: 13px;
    }
    .lacks img {
        width: 16px;
        height: 16px;
    }
    .topples {
        display: grid;
        grid-template-columns: repeat(4, auto);
        gap: 2px 2px;
        justify-items: center;
    }
    .topples .label {
        grid-column: 1 / -1;
        font-size: 12.5px;
        line-height: 1;
        color: var(--pp-dim);
    }
    /* Filled for each Topple there has been, in the color of the empire it found supreme. */
    rect {
        fill: none;
        stroke: var(--pp-dim);
        stroke-width: 1.2;
    }
    rect.gone {
        fill: var(--pp-ivory);
        stroke: var(--pp-ivory);
    }
    .unseen {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
    }
    @container (max-width: 760px) {
        .word {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
        }
        .strip {
            gap: 6px 10px;
            padding: 5px 10px;
        }
        .regime {
            gap: 7px;
        }
        .regime img {
            width: 30px;
            height: 30px;
        }
        .name {
            font-size: 14px;
        }
        .empires {
            flex-shrink: 0;
        }
        .empire {
            gap: 5px;
            padding: 3px 6px;
        }
        .empire :global(svg) {
            width: 20px;
            height: auto;
        }
        .lacks {
            gap: 0;
        }
        .lacks img {
            flex-shrink: 0;
            width: 14.5px;
            height: 14.5px;
        }
        .lacks img + img {
            margin-left: -4px;
        }
    }
    @container (max-width: 600px) {
        .strip {
            flex-wrap: wrap;
            padding: 6px 9px 7px;
        }
        .name {
            font-size: 15px;
        }
        .empires {
            order: 3;
            width: 100%;
        }
        .empire {
            flex: 1 1 0;
            justify-content: center;
            gap: 4px;
            padding: 3px 4px;
        }
        .state {
            font-size: 12px;
        }
        .empire :global(svg) {
            width: 19px;
        }
    }
</style>
