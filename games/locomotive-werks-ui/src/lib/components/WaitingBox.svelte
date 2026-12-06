<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { phaseTag, type HistoryLine } from '$lib/utils/describeAction.js'
    import {
        WaitingFor,
        waitingLines,
        type PreviewPrice,
        type WaitingTurn
    } from '$lib/utils/waiting.js'
    import LineText from './LineText.svelte'
    import LocoName from './LocoName.svelte'
    import PlayerChip from './PlayerChip.svelte'
    import StageBand from './StageBand.svelte'
    import StatusLine from './StatusLine.svelte'

    // Someone else's turn in Development, Capacity or Buy and Ship, in the box of the phase's size,
    // with nothing to press. NOW: who acts and what they are doing. THIS PHASE: each confirmed move
    // so far, in History's words, Passed for a seat that chose nothing. YOUR TURN: the viewer's place and the phase, with a grey preview
    // of their options; "as it stands" marks what an earlier player can still change.
    let { waiting }: { waiting: WaitingTurn } = $props()

    const gameSession = getGameSession()

    const DOING: Record<WaitingFor, string> = {
        [WaitingFor.Developing]: 'is developing',
        [WaitingFor.BuyingCapacity]: 'is buying capacity',
        [WaitingFor.FirstSale]: 'is selling'
    }

    function ordinal(place: number): string {
        const tens = place % 100
        if (tens >= 11 && tens <= 13) return `${place}th`
        return `${place}${['th', 'st', 'nd', 'rd'][place % 10] ?? 'th'}`
    }

    const place = $derived(
        waiting.place
            ? waiting.place.next
                ? "You're next"
                : `You're ${ordinal(waiting.place.seat)}`
            : 'No turn left'
    )
    const preview = $derived(waiting.preview)
</script>

{#snippet prices(items: PreviewPrice[])}
    {#each items as item, index (item.locomotiveId)}
        {#if index > 0}<span class="pd" aria-hidden="true">·</span>{/if}
        <span class="it"
            ><LocoName locomotiveId={item.locomotiveId} quiet /><span class="px">${item.cost}</span
            ></span
        >
    {/each}
{/snippet}

<!-- The money follows the line, after a dot unless the line already has one (a sale's die
     change), and never wraps away from the last word before it. -->
{#snippet withAmount(line: HistoryLine, amount: string)}
    <LineText line={{ ...line, text: line.text.slice(0, -1) }} /><span class="tail"
        ><LineText
            line={{ ...line, text: line.text.slice(-1) }}
        />{#if !line.text.some((part) => typeof part === 'object' && 'dot' in part)}<span class="pd"
                >·</span
            >{/if}<span class="px">{amount}</span></span
    >
{/snippet}

<section class="waiting-box" aria-label="Waiting for your turn">
    <StatusLine />
    <StageBand title="Waiting for your turn" funds="You have" cash={gameSession.myCash} />
    <div class="columns">
        <div class="column now" role="group" aria-label="Now">
            <h3 class="head">Now</h3>
            <p class="actor">
                <span class="ring"><PlayerChip playerId={waiting.actorId} size={34} /></span>
                <b
                    >{gameSession.getPlayerName(waiting.actorId)}
                    {DOING[waiting.doing]}{#if waiting.doing === WaitingFor.FirstSale}{' '}<span
                            class="nw">(first sale)</span
                        >{/if}</b
                >
            </p>
        </div>
        <div class="column phase" role="group" aria-label="This phase">
            <h3 class="head">This phase</h3>
            {#if waiting.moves.length > 0}
                <ol class="moves">
                    {#each waiting.moves as move (move.key)}
                        <li class="move">
                            <PlayerChip playerId={move.playerId} size={24} />
                            <b class="name">{gameSession.getPlayerName(move.playerId)}</b>
                            {#each waitingLines(move) as line, index (index)}
                                <span class="line" class:quiet={line.quiet} class:sub={line.sub}
                                    >{#if line.amount}{@render withAmount(
                                            line,
                                            line.amount
                                        )}{:else}<LineText {line} />{/if}</span
                                >
                            {/each}
                        </li>
                    {/each}
                </ol>
            {:else}
                <p class="empty">No one yet</p>
            {/if}
        </div>
        <div class="column you" role="group" aria-label="Your turn">
            <h3 class="head">Your turn</h3>
            <p class="place">
                <b>{place}</b><span class="pd" aria-hidden="true">·</span><span
                    >{phaseTag(waiting.phase)}</span
                >
            </p>
            {#if waiting.place}
                <div class="preview">
                    {#if preview.develop.length > 0}
                        <p class="row">
                            <span class="items">{@render prices(preview.develop)}</span
                            >{#if waiting.asItStands.options}<span class="ais">as it stands</span
                                >{/if}
                        </p>
                    {/if}
                    {#if preview.buys.length > 0}
                        <p class="row">
                            <span class="label">Buy</span><span class="items"
                                >{@render prices(preview.buys)}</span
                            >
                        </p>
                    {/if}
                    {#if preview.upgradeFrom !== undefined}
                        <p class="row">
                            <span class="label">Upgrade</span><span class="items"
                                ><span class="it"
                                    >from <span class="px">${preview.upgradeFrom}</span></span
                                ></span
                            >
                        </p>
                    {/if}
                    {#if preview.sales.length > 0}
                        <p class="row">
                            <span class="label">Then sell</span><span class="items">
                                {#each preview.sales as sale, index (sale.locomotiveId)}
                                    {#if index > 0}<span class="pd" aria-hidden="true">·</span>{/if}
                                    <span class="it"
                                        ><LocoName locomotiveId={sale.locomotiveId} quiet /><span
                                            class="px">+${sale.income}</span
                                        ></span
                                    >
                                {/each}
                            </span>{#if waiting.asItStands.sales}<span class="ais"
                                    >as it stands</span
                                >{/if}
                        </p>
                    {/if}
                </div>
            {/if}
        </div>
    </div>
</section>

<style>
    .waiting-box {
        display: flex;
        flex-direction: column;
        height: 365px;
        overflow: hidden;
        border-radius: 10px;
        color: #232d36;
        font-family: 'LW Baskerville', Georgia, serif;
    }

    p {
        margin: 0;
    }

    .px {
        font-family: 'LW Abril', Georgia, serif;
        font-weight: 400;
        letter-spacing: 0.01em;
    }

    .pd {
        color: #7d8d99;
    }

    .nw {
        white-space: nowrap;
    }

    /* As the capacity box: 290 px, 360 px and the rest at 1440, in proportion below. */
    .columns {
        display: grid;
        flex: 1;
        grid-template-columns: 290fr 360fr 426fr;
        min-height: 0;
    }

    .column {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
        min-height: 0;
        padding: 10px 14px;
    }

    .column + .column {
        border-left: 1px solid #c8d3dc;
    }

    .head {
        margin: 0;
        color: #46596b;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
    }

    .actor {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 4px 0;
        font-size: 18px;
        line-height: 1.25;
    }

    .ring {
        display: inline-flex;
        flex: none;
        border-radius: 50%;
        box-shadow:
            0 0 0 2px #fff,
            0 0 0 4px #232d36;
    }

    /* A long phase scrolls inside its column, so the box keeps its size. */
    .phase {
        overflow-y: auto;
    }

    .moves {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .move {
        display: grid;
        grid-template-columns: 24px 1fr;
        align-items: start;
        column-gap: 9px;
    }

    .name {
        overflow: hidden;
        font-size: 15px;
        line-height: 24px;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .line {
        display: flex;
        flex-wrap: wrap;
        grid-column: 1 / -1;
        align-items: center;
        gap: 0 5px;
        margin-top: 3px;
        font-size: 14px;
        line-height: 1.35;
    }

    .line.quiet {
        color: #46596b;
        font-style: italic;
    }

    .line.sub {
        padding-left: 12px;
        color: #46596b;
        font-size: 12.5px;
    }

    .tail {
        display: inline-flex;
        align-items: center;
        gap: 0 5px;
        white-space: nowrap;
    }

    .tail .px {
        font-size: 17px;
    }

    .empty {
        display: flex;
        align-items: center;
        min-height: 58px;
        color: #6f8291;
        font-size: 14px;
        font-style: italic;
    }

    .you {
        gap: 10px;
        padding: 10px 18px 12px;
        background: #f7f9fb;
    }

    .you .head {
        padding-bottom: 4px;
        border-bottom: 1px solid #b7c5cf;
    }

    .place {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 0 8px;
        color: #46596b;
        font-size: 16px;
    }

    .place b {
        color: #232d36;
        font-size: 22px;
    }

    .preview {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-top: 8px;
        border-top: 1px solid #c8d3dc;
        color: #46596b;
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px 8px;
        font-size: 14px;
    }

    .label {
        min-width: 92px;
        color: #5d6f7f;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .items {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px 7px;
    }

    .it {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
    }

    .preview .px {
        color: #46596b;
        font-size: 16px;
    }

    .ais {
        color: #5d6f7f;
        font-size: 13px;
        font-style: italic;
    }

    /* A narrow panel (phones and tablets): the columns stack, NOW on one line beside its
       heading. */
    @container lw-action (width < 56rem) {
        .waiting-box {
            height: auto;
        }

        .columns {
            display: block;
        }

        .column {
            gap: 5px;
            padding: 6px 10px;
        }

        .column + .column {
            border-top: 1px solid #c8d3dc;
            border-left: 0;
        }

        .now {
            flex-direction: row;
            align-items: center;
            gap: 10px;
        }

        .now .head {
            min-width: 34px;
        }

        .actor {
            padding: 0;
            font-size: 16px;
        }

        .phase {
            overflow: visible;
        }

        .moves {
            gap: 6px;
        }

        .name {
            font-size: 14px;
        }

        .line {
            font-size: 13.5px;
        }

        .tail .px {
            font-size: 16px;
        }

        .you {
            gap: 6px;
            padding: 6px 12px 8px;
        }

        .place {
            font-size: 15px;
        }

        .place b {
            font-size: 19px;
        }

        .preview {
            gap: 4px;
            padding-top: 6px;
        }

        .row {
            font-size: 13.5px;
        }

        .label {
            min-width: 0;
        }

        .ais {
            font-size: 12px;
        }
    }
</style>
