<script lang="ts">
    import { MachineState } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ShipmentDiceAnimator } from '$lib/animators/shipmentDice.js'
    import { DiceRollAnimator } from '$lib/animators/diceRoll.js'
    import { WerksSlideAnimator } from '$lib/animators/werksSlide.js'
    import { DIE, rowIndex } from '$lib/utils/boardLayout.js'
    import { OrderMark } from '$lib/utils/sellingOrder.js'
    import BoardRow from './board/BoardRow.svelte'
    import PlayerChip from './PlayerChip.svelte'

    // The board: one grid, a row per locomotive in chain order, every row on screen at once on
    // desktop and tablet. Above the rows, the column heads: Initial, Existing orders, Customer
    // Base, the three prices under their icons, and a column per seat in Player Order, saying who
    // acts now and next. A planned upgrade draws its move between the viewer's werks.
    //
    // On a phone (`phone`) the same grid narrows: a turn strip on top (the seats, who acts now and
    // next, the round), then heads for the orders, the one price the step uses and a chip per
    // seat column. The strip and heads stay put while the rows scroll under them.
    let { phone = false }: { phone?: boolean } = $props()

    const gameSession = getGameSession()

    const me = $derived(gameSession.myPlayerId)
    const order = $derived(gameSession.werksOrder)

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

    type SeatHead = { playerId: string; now: boolean; next: boolean; word: string }

    // Each seat's head: "now", "next" or what it did this phase from the Player Order strip, else
    // its place in Player Order; the viewer's says "you" too.
    const seats: SeatHead[] = $derived(
        order.map((playerId, place) => {
            const entry = gameSession.orderStrip.find(
                (candidate) => candidate.playerId === playerId
            )
            const said = entry ? (entry.auto ? 'auto' : WORDS[entry.mark]) : ''
            const word = said || `${place + 1}`
            return {
                playerId,
                now: entry?.mark === OrderMark.Now,
                next: entry?.mark === OrderMark.Next,
                word: playerId === me ? `${word} · you` : word
            }
        })
    )

    const machineState = $derived(gameSession.gameState.machineState)
    const phasePrice = $derived(
        gameSession.isViewingHistory || gameSession.gameState.result
            ? -1
            : machineState === MachineState.Developing
              ? 0
              : machineState === MachineState.ExpandingCapacity
                ? 1
                : machineState === MachineState.Shipping
                  ? 2
                  : -1
    )

    const PRICE_HEADS = [
        {
            label: 'Dev',
            path: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z'
        },
        { label: 'Unit', path: 'M2 21V10l6 4v-4l6 4V5h4v16zM2 21h20' },
        {
            label: 'Inc',
            path: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.6-3.1-1.6M12 6v2M12 16v2'
        }
    ]

    // The planned upgrades, each drawn from the werk it moves units out of to the werk they go
    // into, with the units and what they cost.
    const moves = $derived(
        gameSession.expanding && me
            ? gameSession.invoice.flatMap((line) =>
                  line.step.from
                      ? [
                            {
                                key: `${line.step.from}>${line.step.locomotiveId}`,
                                from: rowIndex(line.step.from),
                                to: rowIndex(line.step.locomotiveId),
                                text: `${line.count} · $${line.cost}`
                            }
                        ]
                      : []
              )
            : []
    )
    const myColumn = $derived(me ? order.indexOf(me) : -1)
    // The phone's price head: the step's price, the unit price outside the three steps.
    const priceHead = $derived(PRICE_HEADS[phasePrice]?.label ?? 'Unit')

    function animate(board: HTMLDivElement) {
        const shipments = new ShipmentDiceAnimator(gameSession, board)
        const rolls = new DiceRollAnimator(gameSession, board, DIE)
        const werks = new WerksSlideAnimator(gameSession, {
            querySelectorAll: (selectors) => board.querySelectorAll<HTMLElement>(selectors),
            columnStep: () => {
                const cell = board.querySelector<HTMLElement>('[data-seat-columns]')
                if (!cell || getComputedStyle(cell).display !== 'grid') {
                    return 0
                }
                return cell.getBoundingClientRect().width / Math.max(1, order.length)
            }
        })
        shipments.register()
        rolls.register()
        werks.register()
        return () => {
            shipments.unregister()
            rolls.unregister()
            werks.unregister()
        }
    }
</script>

<div
    class="board"
    role="group"
    aria-label="The Locomotive Werks board"
    style:--lw-seats={Math.max(1, order.length)}
    {@attach animate}
>
    <div class="top">
        {#if phone}
            <div class="turn-strip">
                <ol aria-label="Player Order">
                    {#each seats as seat (seat.playerId)}
                        <li
                            class:now={seat.now}
                            aria-label="{gameSession.getPlayerName(seat.playerId)}, {seat.word}"
                        >
                            <span class="chip" class:now={seat.now}
                                ><PlayerChip playerId={seat.playerId} size={22} /></span
                            >
                            {#if seat.now || seat.next}<span class="word" aria-hidden="true"
                                    >{seat.word}</span
                                >{/if}
                        </li>
                    {/each}
                </ol>
                <span class="round">Round {gameSession.gameState.round()}</span>
            </div>
        {/if}
        <div class="head">
            <div></div>
            {#if phone}
                <div class="orders-head" aria-hidden="true">Orders › Cust.</div>
                <div class="price-head" aria-hidden="true">{priceHead}</div>
                <div class="seat-heads" aria-hidden="true">
                    {#each seats as seat (seat.playerId)}
                        <span class="seat-head" class:me={seat.playerId === me}>
                            <span class="chip" class:now={seat.now}
                                ><PlayerChip playerId={seat.playerId} size={19} /></span
                            >
                        </span>
                    {/each}
                </div>
                <div></div>
            {:else}
                <div class="orders-head" aria-hidden="true">
                    <span class="initial">Initial</span><span class="existing"
                        ><span class="lead">Initial&nbsp;·&nbsp;</span>Existing orders</span
                    ><span>Cust.</span>
                </div>
                <div class="price-heads" aria-hidden="true">
                    {#each PRICE_HEADS as head, column (head.label)}
                        <span class:now={phasePrice === column}
                            ><svg viewBox="0 0 24 24"><path d={head.path}></path></svg
                            >{head.label}</span
                        >
                    {/each}
                </div>
                <div></div>
                <ol class="seat-heads" aria-label="Player Order">
                    {#each seats as seat (seat.playerId)}
                        <li
                            class="seat-head"
                            class:me={seat.playerId === me}
                            aria-label="{gameSession.getPlayerName(seat.playerId)}, {seat.word}"
                        >
                            <span class="chip" class:now={seat.now}
                                ><PlayerChip playerId={seat.playerId} size={22} /></span
                            >
                            <span class="word" class:now={seat.now}>{seat.word}</span>
                        </li>
                    {/each}
                </ol>
            {/if}
        </div>
    </div>

    <div class="rows">
        {#each gameSession.boardState.spaces as space, index (space.locomotiveId)}
            <BoardRow {space} {index} {phone} />
        {/each}
        {#if myColumn >= 0 && !phone}
            {#each moves as move (move.key)}
                <div
                    class="move"
                    style:--from={move.from}
                    style:--span={move.to - move.from}
                    style:--column={myColumn}
                    aria-hidden="true"
                >
                    <span class="move-label">{move.text}</span>
                </div>
            {/each}
        {/if}
    </div>
</div>

<style>
    /* Desktop: rows of 41 px, every row on screen. The column widths here are the grid's, shared
       by the heads and every row. */
    .board {
        --lw-row-height: 41px;
        --lw-strip-height: 41px;
        --lw-tile-size: 30px;
        --lw-c-id: 64px;
        --lw-c-orders: calc(var(--lw-strip-height) * 262 / 41 + 8px);
        --lw-c-prices: 128px;
        --lw-c-act: 132px;
        --lw-fixed: calc(
            var(--lw-c-id) + var(--lw-c-orders) + var(--lw-c-prices) + var(--lw-c-act)
        );
        --lw-price-font: 16px;
        --lw-act-height: 29px;
        --lw-werk-width: 36px;
        --lw-werk-height: 28px;
        --lw-werk-font: 18px;
        margin: 0 auto;
        max-width: 1400px;
        overflow: hidden;
        border-radius: 0 0 10px 10px;
        background: var(--lw-card);
        box-shadow: 0 0 0 1px var(--lw-line);
        color: var(--lw-ink);
        font-family: var(--lw-serif);
        user-select: none;
    }

    /* Tablet, and any coarse pointer: rows of 44 px. */
    @media (pointer: coarse) {
        .board {
            --lw-row-height: 44px;
            --lw-act-height: 36px;
        }
    }

    @container lw-table (width < 860px) {
        .board {
            --lw-row-height: 44px;
            --lw-strip-height: 29px;
            --lw-tile-size: 24px;
            --lw-c-id: 42px;
            --lw-c-orders: calc(var(--lw-strip-height) * 262 / 41 + 4px);
            --lw-c-prices: 80px;
            --lw-c-act: 100px;
            --lw-price-font: 14px;
            --lw-act-height: 36px;
            --lw-werk-width: 28px;
            --lw-werk-height: 24px;
            --lw-werk-font: 15px;
        }
    }

    .head {
        display: grid;
        grid-template-columns:
            var(--lw-c-id) var(--lw-c-orders) var(--lw-c-prices) var(--lw-c-act)
            minmax(0, 1fr);
        align-items: center;
        height: 40px;
        border-bottom: 1px solid var(--lw-line);
        background: var(--lw-paper);
        color: var(--lw-soft);
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
    }

    .orders-head {
        display: grid;
        grid-template-columns:
            calc(var(--lw-strip-height) * 44 / 41) calc(var(--lw-strip-height) * 172 / 41)
            1fr;
        letter-spacing: 0.01em;
        white-space: nowrap;
    }

    .orders-head > span {
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .orders-head .lead {
        display: none;
    }

    .price-heads {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        text-align: center;
    }

    .price-heads span {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1px;
        font-size: 9.5px;
    }

    .price-heads svg {
        width: 14px;
        height: 14px;
        fill: none;
        stroke: currentColor;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 2;
    }

    .price-heads .now {
        color: var(--lw-ink);
    }

    .seat-heads {
        display: grid;
        grid-template-columns: repeat(var(--lw-seats), minmax(0, 1fr));
        height: 100%;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .seat-head {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1px;
        min-width: 0;
        letter-spacing: 0;
        text-transform: none;
    }

    .seat-head.me {
        background: var(--lw-mine);
    }

    .chip {
        display: inline-flex;
        border-radius: 50%;
    }

    .chip.now {
        box-shadow:
            0 0 0 2px var(--lw-paper),
            0 0 0 4px var(--lw-ink);
    }

    .word {
        overflow: hidden;
        max-width: 100%;
        font-size: 11px;
        font-weight: 400;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .word.now {
        color: var(--lw-ink);
        font-weight: 700;
    }

    /* Tablet: narrower seat columns, so a head's word may take two lines. */
    @container lw-table (width < 860px) {
        .head {
            height: 48px;
        }

        /* The Initial box is too narrow for its word: one label runs over it and the Existing
           Orders. */
        .orders-head {
            font-size: 9px;
        }

        .orders-head .initial {
            display: none;
        }

        .orders-head .existing {
            grid-column: 1 / 3;
        }

        .orders-head .lead {
            display: inline;
        }

        .word {
            font-size: 10px;
            line-height: 1.05;
            text-align: center;
            white-space: normal;
        }
    }

    .rows {
        position: relative;
    }

    /* A planned upgrade: a dashed amber bracket from the werk it moves out of down to the werk it
       moves into, with the units and their cost. */
    .move {
        position: absolute;
        top: calc((var(--from) + 0.5) * var(--lw-row-height));
        left: calc(
            var(--lw-fixed) + (100% - var(--lw-fixed)) * (var(--column) + 0.5) / var(--lw-seats) +
                var(--lw-werk-width) / 2 + 5px
        );
        width: 18px;
        height: calc(var(--span) * var(--lw-row-height));
        border: 2.5px dashed var(--lw-gold);
        border-left: 0;
        border-radius: 0 12px 12px 0;
        pointer-events: none;
    }

    .move::after {
        content: '';
        position: absolute;
        bottom: -7px;
        left: -6px;
        border-top: 6px solid transparent;
        border-right: 9px solid var(--lw-gold);
        border-bottom: 6px solid transparent;
    }

    .move-label {
        position: absolute;
        top: 50%;
        left: 6px;
        padding: 1px 8px;
        border-radius: 999px;
        background: var(--lw-ink);
        color: var(--lw-on-ink);
        font-size: 13px;
        font-weight: 700;
        white-space: nowrap;
        transform: translateY(-50%);
    }

    /* Phone: the narrow grid of the rows, 30 px heads under a turn strip, both kept on screen. */
    @container lw-table (width < 520px) {
        .board {
            --lw-strip-height: 31.5px;
            --lw-tile-size: 28px;
            overflow: clip;
            border-radius: 0;
        }

        .top {
            position: sticky;
            top: 0;
            z-index: 2;
        }

        .head {
            grid-template-columns: 32px minmax(0, 1fr) 40px 124px 72px;
            column-gap: 3px;
            height: 30px;
            padding: 0 6px 0 8px;
        }

        .orders-head {
            display: block;
            overflow: hidden;
            font-size: 10px;
            letter-spacing: 0.06em;
            text-overflow: ellipsis;
        }

        .price-head {
            padding-right: 4px;
            color: var(--lw-ink);
            font-size: 10px;
            letter-spacing: 0.06em;
            text-align: right;
        }

        .seat-head {
            flex-direction: row;
        }

        .chip.now {
            box-shadow:
                0 0 0 2px var(--lw-paper),
                0 0 0 3.5px var(--lw-ink);
        }

        .turn-strip {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 2px 8px 2px 4px;
            border-bottom: 1px solid var(--lw-line);
            background: var(--lw-paper);
        }

        .turn-strip ol {
            display: flex;
            flex: 1;
            gap: 10px;
            min-width: 0;
            margin: 0;
            padding: 4px;
            overflow-x: auto;
            list-style: none;
        }

        .turn-strip li {
            display: flex;
            flex: none;
            align-items: center;
            gap: 4px;
            color: var(--lw-soft);
            font-size: 13px;
            white-space: nowrap;
        }

        .turn-strip li.now {
            color: var(--lw-ink);
            font-weight: 700;
        }

        .turn-strip .word {
            max-width: none;
            font-size: inherit;
            font-weight: inherit;
            white-space: nowrap;
        }

        .round {
            flex: none;
            font-size: 14px;
            font-weight: 700;
        }
    }
</style>
