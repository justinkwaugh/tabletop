<script lang="ts">
    import { PhaseName } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { OrderMark } from '$lib/utils/sellingOrder.js'
    import PlayerChip from './PlayerChip.svelte'

    // The selling box's status line: the round's sequence of play with the phase in progress
    // filled in (a pill and dots on phones), and the Player Order strip marking who has sold, who is
    // selling now and who is next. No selling-round number is shown.
    const gameSession = getGameSession()

    const state = $derived(gameSession.gameState)
    const current = $derived(state.phaseManager.currentPhase?.name)
    const phases = $derived([
        { name: PhaseName.Development, label: 'Development' },
        gameSession.buyAndShip
            ? { name: PhaseName.CapacityAndFirstShipment, label: 'Capacity & First Sale' }
            : { name: PhaseName.ProductionCapacity, label: 'Capacity' },
        { name: PhaseName.Production, label: 'Production' },
        { name: PhaseName.Taxes, label: 'Taxes' },
        { name: PhaseName.MarketDemands, label: 'Market Demands' }
    ])
    const at = $derived(phases.findIndex((phase) => phase.name === current))

    const WORDS: Record<OrderMark, string> = {
        [OrderMark.Sold]: 'sold',
        [OrderMark.Held]: 'held',
        [OrderMark.Passed]: 'passed',
        [OrderMark.Now]: 'now',
        [OrderMark.Next]: 'next',
        [OrderMark.Waiting]: '',
        [OrderMark.Passes]: 'passes'
    }

    function word(playerId: string, mark: OrderMark, auto: boolean): string {
        const said = auto ? 'auto' : WORDS[mark]
        if (playerId !== gameSession.myPlayerId) {
            return said
        }
        return said ? `you · ${said}` : 'you'
    }
</script>

<div class="status">
    <div class="flow">
        <span class="round">Round {state.round()}</span>
        <ol class="phases" aria-label="Sequence of play">
            {#each phases as phase, index (phase.name)}
                {#if index > 0}<li class="sep" aria-hidden="true">›</li>{/if}
                <li
                    class:done={index < at}
                    class:on={index === at}
                    aria-current={index === at ? 'step' : undefined}
                >
                    {phase.label}
                </li>
            {/each}
        </ol>
        <span class="pill" aria-hidden="true">{phases[at]?.label}</span>
        <span class="dots" aria-hidden="true">
            {#each phases as phase, index (phase.name)}
                <i class:done={index < at} class:on={index === at}></i>
            {/each}
        </span>
    </div>
    {#if gameSession.sellingOrder.length > 0}
        <div class="order">
            <span class="label">Player<br />Order</span>
            <ol class="seats" aria-label="Player Order">
                {#each gameSession.sellingOrder as entry, index (entry.playerId)}
                    {@const said = word(entry.playerId, entry.mark, entry.auto)}
                    <li
                        class="seat {entry.mark}"
                        aria-label="{index + 1}. {gameSession.getPlayerName(entry.playerId)}{said
                            ? `, ${said}`
                            : ''}"
                    >
                        <span class="top">
                            <i>{index + 1}</i>
                            <span class="chip">
                                <PlayerChip playerId={entry.playerId} />
                                {#if entry.mark === OrderMark.Sold}<span class="tick">✓</span>{/if}
                            </span>
                        </span>
                        <span class="word">{said || ' '}</span>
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
    .passes .word {
        font-style: italic;
        color: #5d6f7f;
    }

    .held .chip,
    .passed .chip,
    .passes .chip {
        opacity: 0.55;
    }

    /* Phones: Round, the pill and the phase dots on one line, the strip beneath. */
    @media (max-width: 639px) {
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
