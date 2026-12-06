<script lang="ts">
    import { locomotiveData, type LocomotiveId } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { kindColor, kindOf, locomotiveName } from '$lib/utils/locomotives.js'
    import ConfirmButton from './ConfirmButton.svelte'
    import KindShape from './KindShape.svelte'
    import StageBand from './StageBand.svelte'
    import StatusLine from './StatusLine.svelte'

    // Locomotive Development: one line per locomotive the player may develop, its cost on the
    // right, greyed with the player's cash when they cannot afford it. A press chooses a line; the
    // confirm names the choice, with Develop nothing beneath it. The no-undo line shows only when
    // the choice rolls the next locomotive's Initial Orders die, and names that locomotive.
    const gameSession = getGameSession()

    const lines = $derived(gameSession.developLines)
    const chosen = $derived(gameSession.chosenLocomotive)
    const rollsFor = $derived(gameSession.chosenRollsFor)
    const cash = $derived(gameSession.myCash)
</script>

{#snippet nameTag(locomotiveId: LocomotiveId)}
    <span class="tag-name">
        <span class="generation" style:--kind={kindColor(locomotiveId, gameSession.kindPalette)}
            >{locomotiveData(locomotiveId).generation}{#if gameSession.colorBlind}<svg
                    class="shape"
                    viewBox="-6 -6 12 12"
                    aria-hidden="true"><KindShape kind={kindOf(locomotiveId)} size={10} /></svg
                >{/if}</span
        >
        <span class="name">{locomotiveName(locomotiveId)}</span>
    </span>
{/snippet}

<section class="develop-stage" aria-label="Development">
    <StatusLine />
    <StageBand title="Develop a locomotive" funds="you have" {cash} />
    <div class="body">
        <div class="lines" role="group" aria-label="Locomotives you can develop">
            {#each lines as line (line.locomotiveId)}
                {@const name = locomotiveName(line.locomotiveId)}
                {#if line.affordable}
                    {@const on = chosen === line.locomotiveId}
                    <button
                        type="button"
                        class="line"
                        class:on
                        aria-pressed={on}
                        disabled={gameSession.busy}
                        onclick={() => gameSession.chooseLocomotive(line.locomotiveId)}
                        aria-label="Develop {name} for ${line.cost}"
                    >
                        <span class="radio" aria-hidden="true">{on ? '✓' : ''}</span>
                        {@render nameTag(line.locomotiveId)}
                        <span class="cost px">${line.cost}</span>
                    </button>
                {:else}
                    <div
                        class="line off"
                        role="note"
                        aria-label="{name}: ${line.cost}, you have ${cash}"
                    >
                        <span class="radio none"></span>
                        {@render nameTag(line.locomotiveId)}
                        <span class="short">
                            <span class="cost px">${line.cost}</span>
                            <span class="why"><span class="sep">·</span> you have ${cash}</span>
                        </span>
                    </div>
                {/if}
            {/each}
        </div>
        <div class="act">
            <p class="note" class:shown={rollsFor !== undefined}>
                {#if rollsFor !== undefined}No undo once the die for {locomotiveName(rollsFor)} is rolled.{/if}
            </p>
            <div class="stack">
                {#if chosen !== undefined}
                    <ConfirmButton
                        label="Develop {locomotiveName(chosen)} · ${locomotiveData(chosen)
                            .developmentCost}"
                        onclick={() => gameSession.develop(chosen)}
                    />
                {:else}
                    <button type="button" class="primary confirm dim" disabled
                        >Develop · choose one</button
                    >
                {/if}
                <button
                    type="button"
                    class="secondary nothing"
                    disabled={gameSession.busy}
                    onclick={() => gameSession.passDevelopment()}>Develop nothing</button
                >
            </div>
        </div>
    </div>
</section>

<style>
    .develop-stage {
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border-radius: 10px;
        color: #232d36;
        font-family: 'LW Baskerville', Georgia, serif;
    }

    .px {
        font-family: 'LW Abril', Georgia, serif;
        font-weight: 400;
        letter-spacing: 0.01em;
    }

    /* Desktop: the list in a 400 px column, the no-undo line and the stacked buttons beside it,
       at the foot. The no-undo line keeps its space, so the box does not change height. */
    .body {
        display: grid;
        grid-template-columns: minmax(0, 400px) minmax(0, 1fr);
        align-items: end;
        gap: 28px;
        padding: 10px 14px 12px;
    }

    .lines {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .line {
        display: grid;
        grid-template-columns: 26px 1fr auto;
        align-items: center;
        gap: 10px;
        min-height: 48px;
        border: 2px solid #d39a12;
        border-radius: 9px;
        padding: 3px 14px 3px 10px;
        background: #f7f9fb;
        color: #232d36;
        font-family: inherit;
        text-align: left;
    }

    @media (hover: hover) {
        button.line:hover:not(:disabled) {
            background: #fbf1d6;
        }
    }

    .line.on {
        border-color: #b07a00;
        background: #f5dc9a;
        box-shadow: 0 0 0 1px #b07a00;
    }

    .line.off {
        border: 1.5px solid #e1e7ec;
        background: #e1e7ec;
        color: #5d6f7f;
    }

    .radio {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border: 2px solid #b07a00;
        border-radius: 50%;
        background: #fff;
        color: #f5dc9a;
        font:
            700 13px 'Helvetica Neue',
            Arial,
            sans-serif;
    }

    .on .radio {
        border-color: #232d36;
        background: #232d36;
    }

    .radio.none {
        border: 0;
        background: none;
    }

    .tag-name {
        display: inline-flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
    }

    .generation {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 26px;
        height: 26px;
        border: 1.5px solid #232d36;
        border-radius: 5px;
        background: var(--kind);
        color: #16140f;
        font-family: 'LW Abril', Georgia, serif;
        font-size: 17px;
    }

    .off .generation {
        opacity: 0.6;
    }

    .shape {
        width: 10px;
        height: 10px;
        margin-left: 2px;
    }

    .name {
        font-size: 17px;
        font-weight: 700;
        white-space: nowrap;
    }

    .cost {
        color: #16140f;
        font-size: 25px;
        line-height: 1;
    }

    /* The grey cost beside the cash on one baseline, a middle dot between; stacked on phones,
       without the dot. */
    .short {
        display: inline-flex;
        align-items: baseline;
        gap: 8px;
    }

    .off .cost {
        color: #7f8f9b;
    }

    .why {
        color: #5d6f7f;
        font-size: 12.5px;
        white-space: nowrap;
    }

    .sep {
        margin-right: 4px;
    }

    .act {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 8px;
        min-width: 0;
    }

    .note {
        display: flex;
        align-items: center;
        min-height: 34px;
        margin: 0;
        border-left: 4px solid transparent;
        border-radius: 4px;
        padding: 6px 10px;
        font-size: 14px;
        font-weight: 700;
    }

    .note.shown {
        border-left-color: #232d36;
        background: #dbe3e9;
    }

    .stack {
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: 300px;
        max-width: 100%;
    }

    .stack :global(.confirm),
    .nothing {
        justify-content: center;
        min-height: 42px;
        border: 2px solid #25303a;
        padding: 0 18px;
        white-space: nowrap;
    }

    .nothing {
        background: #f7f9fb;
    }

    .dim {
        border-color: #c9d3da;
        background: #c9d3da;
        color: #5f7180;
    }

    /* A narrow panel (phones and tablets): the lines full width, then the no-undo line when the
       choice rolls, then the two buttons stacked full width, 44 px or taller, the pair kept in
       view. */
    @container lw-action (width < 56rem) {
        .body {
            display: flex;
            flex-direction: column;
            align-items: stretch;
            gap: 7px;
            padding: 8px 10px 10px;
        }

        .line {
            min-height: 50px;
            padding: 3px 12px 3px 8px;
        }

        .radio {
            width: 22px;
            height: 22px;
        }

        .name {
            font-size: 16px;
        }

        .short {
            flex-direction: column;
            align-items: flex-end;
            gap: 0;
        }

        .sep {
            display: none;
        }

        .cost {
            font-size: 22px;
        }

        .act {
            position: sticky;
            bottom: 0;
            align-items: stretch;
            gap: 7px;
            background: #e9eef2;
        }

        .note {
            font-size: 13.5px;
        }

        .note:not(.shown) {
            display: none;
        }

        .stack {
            width: 100%;
        }

        .stack :global(.confirm),
        .nothing {
            min-height: 44px;
            padding: 0 14px;
            font-size: 14.5px;
        }
    }
</style>
