<script lang="ts">
    import { PhaseName } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { OrderMark } from '$lib/utils/sellingOrder.js'
    import PlayerChip from './PlayerChip.svelte'

    // A box's status line: the round's sequence of play with the phases in progress filled in (a
    // pill and dots on phones), and the Player Order strip. In the selling box the strip marks who
    // has sold, who is selling now and who is next; no selling-round number is shown. In
    // Development and Capacity it ticks who developed or bought and says so, says who passed or
    // was skipped, and marks who acts now and next.
    // Production Capacity is named in full while in progress, in the phone's pill and where the
    // desktop line has room for it. At the end of a round (`ended`) the
    // line shows that round with Taxes and Market Demands both in progress, and the strip the Player
    // Order of the round about to start, "first" under its first place.
    // At the end of the game (`over`) only Taxes is in progress, Market Demands is struck through,
    // and the strip keeps the last round's order with only the "you" mark.
    let { ended }: { ended?: { round: number; order: string[]; over?: boolean } } = $props()

    const gameSession = getGameSession()

    const state = $derived(gameSession.gameState)
    const phases = $derived([
        { name: PhaseName.Development, label: 'Development' },
        gameSession.buyAndShip
            ? { name: PhaseName.CapacityAndFirstShipment, label: 'Capacity & First Sale' }
            : { name: PhaseName.ProductionCapacity, label: 'Capacity', lead: 'Production' },
        { name: PhaseName.Production, label: 'Production' },
        { name: PhaseName.Taxes, label: 'Taxes' },
        { name: PhaseName.MarketDemands, label: 'Market Demands' }
    ])
    const over = $derived(ended?.over === true)
    const current: string[] = $derived(
        over
            ? [PhaseName.Taxes]
            : ended
              ? [PhaseName.Taxes, PhaseName.MarketDemands]
              : [state.phaseManager.currentPhase?.name ?? '']
    )
    const on = $derived(phases.map((phase) => current.includes(phase.name)))
    const at = $derived(on.indexOf(true))
    const pill = $derived(
        [
            ...phases
                .filter((_, index) => on[index])
                .map((phase) => ('lead' in phase ? `${phase.lead} ${phase.label}` : phase.label)),
            ...(over ? ['Game over'] : [])
        ].join(' · ')
    )

    const WORDS: Record<OrderMark, string> = {
        [OrderMark.Sold]: 'sold',
        [OrderMark.Developed]: 'developed',
        [OrderMark.Bought]: 'bought',
        [OrderMark.Held]: 'held',
        [OrderMark.Passed]: 'passed',
        [OrderMark.Skipped]: 'skipped',
        [OrderMark.Now]: 'now',
        [OrderMark.Next]: 'next',
        [OrderMark.Waiting]: '',
        [OrderMark.Passes]: 'passes'
    }

    // A tick on the chip of a seat that took its turn: sold, developed or bought.
    const TICKED = [OrderMark.Sold, OrderMark.Developed, OrderMark.Bought]

    type Seat = { playerId: string; mark?: OrderMark; said: string }

    function word(playerId: string, said: string): string {
        if (playerId !== gameSession.myPlayerId) {
            return said
        }
        return said ? `you · ${said}` : 'you'
    }

    const seats: Seat[] = $derived(
        ended
            ? ended.order.map((playerId, index) => ({
                  playerId,
                  said: word(playerId, index === 0 && !over ? 'first' : '')
              }))
            : gameSession.orderStrip.map((entry) => ({
                  playerId: entry.playerId,
                  mark: entry.mark,
                  said: word(entry.playerId, entry.auto ? 'auto' : WORDS[entry.mark])
              }))
    )
</script>

<div class="status">
    <div class="flow" class:pair={current.length > 1 || over}>
        <span class="round">Round {ended ? ended.round : state.round()}</span>
        <ol class="phases" aria-label="Sequence of play">
            {#each phases as phase, index (phase.name)}
                {#if index > 0}<li class="sep" aria-hidden="true">›</li>{/if}
                <li
                    class:done={index < at}
                    class:on={on[index]}
                    aria-current={on[index] ? 'step' : undefined}
                >
                    {#if over && phase.name === PhaseName.MarketDemands}
                        <s>{phase.label}</s>
                    {:else}
                        {#if on[index] && 'lead' in phase}<span class="lead"
                                >{`${phase.lead} `}</span
                            >{/if}{phase.label}
                    {/if}
                </li>
            {/each}
        </ol>
        <span class="pill" aria-hidden="true">{pill}</span>
        <span class="dots" aria-hidden="true">
            {#each phases as phase, index (phase.name)}
                <i class:done={index < at} class:on={on[index]}></i>
            {/each}
        </span>
    </div>
    {#if seats.length > 0}
        <div class="order">
            <span class="label">Player<br />Order</span>
            <ol class="seats" aria-label="Player Order">
                {#each seats as seat, index (seat.playerId)}
                    <li
                        class="seat {seat.mark ?? ''}"
                        aria-label="{index + 1}. {gameSession.getPlayerName(
                            seat.playerId
                        )}{seat.said ? `, ${seat.said}` : ''}"
                    >
                        <span class="top">
                            <i>{index + 1}</i>
                            <span class="chip">
                                <PlayerChip playerId={seat.playerId} />
                                {#if seat.mark !== undefined && TICKED.includes(seat.mark)}<span
                                        class="tick">✓</span
                                    >{/if}
                            </span>
                        </span>
                        <span class="word">{seat.said || ' '}</span>
                    </li>
                {/each}
            </ol>
        </div>
    {/if}
</div>

<style>
    /* Where the Player Order strip cannot fit beside the sequence of play, it wraps beneath it. */
    .status {
        display: flex;
        flex: none;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 12px;
        min-height: 38px;
        padding: 6px 10px;
        border-bottom: 1px solid #c8d3dc;
    }

    .flow {
        display: flex;
        align-items: center;
        gap: 8px;
        white-space: nowrap;
    }

    .round {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .phases {
        display: flex;
        align-items: center;
        gap: 4px;
        margin: 0;
        padding: 0;
        font-size: 13px;
        list-style: none;
        color: #7d8d99;
    }

    .phases .done {
        color: #46596b;
    }

    .phases .sep {
        color: #9aabb8;
    }

    .phases .on {
        border-radius: 999px;
        padding: 2px 10px 3px;
        background: #25303a;
        color: #e9eef2;
        font-weight: 700;
    }

    .pill,
    .dots {
        display: none;
    }

    /* The full name of the phase in progress, where the line has room for it. */
    .lead {
        display: none;
    }

    @container lw-action (width >= 64rem) {
        .lead {
            display: inline;
        }
    }

    /* Narrower desktop panels keep the strip beside the sequence of play by dropping its label;
       the list keeps its name. */
    @container lw-action (56rem <= width < 64rem) {
        .label {
            display: none;
        }
    }

    .order {
        display: flex;
        align-items: center;
        gap: 4px;
        margin-left: auto;
        white-space: nowrap;
    }

    .label {
        margin-right: 2px;
        color: #46596b;
        font-size: 12px;
        font-weight: 700;
        line-height: 1.15;
        letter-spacing: 0.08em;
        text-align: right;
        text-transform: uppercase;
    }

    .seats {
        display: flex;
        gap: 2px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .seat {
        position: relative;
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        width: 68px;
        padding: 3px 0;
        border-radius: 9px;
    }

    .top {
        display: inline-flex;
        align-items: center;
        gap: 3px;
    }

    .top i {
        min-width: 8px;
        color: #46596b;
        font-size: 12px;
        font-style: normal;
        font-weight: 700;
        text-align: right;
    }

    .chip {
        position: relative;
        display: inline-flex;
    }

    .tick {
        position: absolute;
        right: -5px;
        bottom: -4px;
        width: 17px;
        height: 17px;
        border-radius: 50%;
        background: #fff;
        box-shadow: 0 0 0 1px #8fa2b1;
        color: #232d36;
        font:
            700 12px/17px 'Helvetica Neue',
            Arial,
            sans-serif;
        text-align: center;
    }

    .word {
        color: #46596b;
        font-size: 12px;
        line-height: 1.1;
        text-align: center;
        white-space: normal;
    }

    .now {
        background: #fff;
        box-shadow: inset 0 0 0 2px #232d36;
    }

    .now .word,
    .next .word {
        color: #232d36;
        font-weight: 700;
    }

    .held .word,
    .passed .word,
    .skipped .word,
    .passes .word {
        font-style: italic;
        color: #5d6f7f;
    }

    .held .chip,
    .passed .chip,
    .skipped .chip,
    .passes .chip {
        opacity: 0.55;
    }

    /* A narrow panel (phones and tablets): Round, the pill and the phase dots on one line, the
       strip beneath. */
    @container lw-action (width < 56rem) {
        .status {
            flex-direction: column;
            align-items: stretch;
            gap: 4px;
            padding: 5px 8px 6px;
        }

        .flow {
            gap: 6px;
        }

        .phases {
            display: none;
        }

        .pill {
            display: inline;
            overflow: hidden;
            border-radius: 999px;
            padding: 2px 9px 3px;
            background: #25303a;
            color: #e9eef2;
            font-size: 12.5px;
            font-weight: 700;
            text-overflow: ellipsis;
        }

        .dots {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            margin-left: auto;
        }

        .dots i {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: #b3c1cc;
        }

        .dots i.done {
            background: #6f8291;
        }

        .dots i.on {
            width: 18px;
            border-radius: 4px;
            background: #25303a;
        }

        /* Two phases in progress at once (the end of a round): the longer pill and both dots
           tighten to stay on one line in the phone's game column, and the pill gives way last. */
        .flow.pair {
            min-width: 0;
            gap: 5px;
        }

        .pair .pill {
            min-width: 0;
            padding: 2px 8px 3px;
            font-size: 12px;
        }

        .pair .dots {
            flex: none;
            gap: 3px;
        }

        .pair .dots i.on {
            width: 10px;
        }

        .order {
            margin-left: 0;
        }

        .label {
            display: none;
        }

        .seats {
            display: grid;
            flex: 1;
            grid-auto-columns: 1fr;
            grid-auto-flow: column;
        }

        .seat {
            width: auto;
        }
    }
</style>
