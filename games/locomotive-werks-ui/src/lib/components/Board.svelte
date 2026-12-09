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

    // The board: the works' order book, one grid ruled on its page, a row per locomotive in chain
    // order, every row on screen at once on desktop and tablet. The page opens with its title line
    // and the clerk's stamp of the round, then the column heads: Initial, Existing orders,
    // Customer Base, the three prices under their icons, and a column per seat in Player Order,
    // saying who acts now and next. A planned upgrade draws its move between the viewer's werks.
    //
    // On a phone (`phone`) the same grid narrows: a turn strip on the desk above the book (the
    // seats, who acts now and next, the round on a brass plate), then heads for the orders, the
    // one price the step uses and a chip per seat column. The strip and heads stay put while the
    // rows scroll under them.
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

    type SeatHead = { playerId: string; now: boolean; next: boolean; word: string; ring: string }

    // Each seat's head: "now", "next" or what it did this phase from the Player Order strip, else
    // its place in Player Order; the viewer's says "you" too. The ring round the chip of the seat
    // acting now is the seat's own colour, its edge when it has one (the white seat).
    const seats: SeatHead[] = $derived(
        order.map((playerId, place) => {
            const entry = gameSession.orderStrip.find(
                (candidate) => candidate.playerId === playerId
            )
            const said = entry ? (entry.auto ? 'auto' : WORDS[entry.mark]) : ''
            const word = said || `${place + 1}`
            const paint = gameSession.seatPaint(playerId)
            return {
                playerId,
                now: entry?.mark === OrderMark.Now,
                next: entry?.mark === OrderMark.Next,
                word: playerId === me ? `${word} · you` : word,
                ring: paint.edge ?? paint.fill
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

{#snippet chip(seat: SeatHead, size: number)}
    <span class="chip" class:now={seat.now} style:--seat-ring={seat.ring}
        ><PlayerChip playerId={seat.playerId} {size} /></span
    >
{/snippet}

<div
    class="board"
    role="group"
    aria-label="The Locomotive Werks board"
    style:--lw-seats={Math.max(1, order.length)}
    {@attach animate}
>
    {#if phone}
        <div class="turn-strip">
            <ol aria-label="Player Order">
                {#each seats as seat (seat.playerId)}
                    <li
                        class:now={seat.now}
                        aria-label="{gameSession.getPlayerName(seat.playerId)}, {seat.word}"
                    >
                        {@render chip(seat, 22)}
                        {#if seat.now || seat.next}<span class="word" aria-hidden="true"
                                >{seat.word}</span
                            >{/if}
                    </li>
                {/each}
            </ol>
            <span class="round">Round {gameSession.gameState.round()}</span>
        </div>
    {/if}
    <div class="book">
        <div class="title" aria-hidden="true">Order Book</div>
        {#if !phone}
            <span class="stamp" aria-hidden="true">Round {gameSession.gameState.round()}</span>
        {/if}
        <div class="head">
            <div></div>
            {#if phone}
                <div class="orders-head" aria-hidden="true">Orders › Cust.</div>
                <div class="price-head" aria-hidden="true">{priceHead}</div>
                <div class="seat-heads" aria-hidden="true">
                    {#each seats as seat (seat.playerId)}
                        <span class="seat-head" class:me={seat.playerId === me}>
                            {@render chip(seat, 19)}
                        </span>
                    {/each}
                </div>
                <div></div>
            {:else}
                <div class="orders-head" aria-hidden="true">
                    <span class="initial">Initial</span><span class="existing"
                        ><span class="lead">Initial&nbsp;·&nbsp;</span>Existing orders</span
                    ><span class="cust">Cust.</span>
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
                            {@render chip(seat, 22)}
                            <span class="word" class:now={seat.now}>{seat.word}</span>
                        </li>
                    {/each}
                </ol>
            {/if}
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
</div>

<style>
    /* Desktop: rows of 41 px, every row on screen. The column widths here are the grid's, shared
       by the heads and every row, and so are the page's rulings: a green feint line between the
       cells, red double rules before the prices and the seats, and inside the orders column the
       feint lines either side of the Existing Orders, at the strip's own places. Its dice are
       inked blue-black, as the page's entries are. */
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
        --lw-price-font: 17px;
        --lw-act-height: 29px;
        --lw-werk-width: 36px;
        --lw-werk-height: 28px;
        --lw-werk-font: 18px;
        --lw-die-body: #1a2e4f;
        --lw-die-face: #1f3659;
        --lw-die-rim: #3b5478;
        --lw-rule: 3px double var(--lw-red);
        --lw-feint: 1px solid var(--lw-hair);
        --lw-rule-drawn: linear-gradient(
                90deg,
                var(--lw-red) 0 1px,
                transparent 1px 2px,
                var(--lw-red) 2px 3px,
                transparent 3px
            )
            left / 3px 100% no-repeat;
        --lw-order-rules:
            linear-gradient(var(--lw-hair), var(--lw-hair))
                calc(var(--lw-c-id) + var(--lw-strip-height) * 40 / 41) 0 / 1px 100% no-repeat,
            linear-gradient(var(--lw-hair), var(--lw-hair))
                calc(var(--lw-c-id) + var(--lw-strip-height) * 203 / 41) 0 / 1px 100% no-repeat,
            linear-gradient(var(--lw-hair), var(--lw-hair))
                calc(var(--lw-c-id) + var(--lw-strip-height) * 218 / 41) 0 / 1px 100% no-repeat;
        margin: 0 auto;
        max-width: 1400px;
        color: var(--lw-ink);
        font-family: var(--lw-words);
        user-select: none;
    }

    /* The book: a woven buckram cover with a stitched spine and stitched leather corners; inside,
       aged ledger paper with grain, fibre, foxing and a darker edge. */
    .book {
        position: relative;
        overflow: clip;
        border: 11px solid transparent;
        border-radius: 4px;
        background:
            radial-gradient(ellipse at 50% 45%, transparent 55%, #5b7a4a2e 100%) padding-box,
            radial-gradient(circle at 88% 78%, #7a8a4a1c 0 14px, transparent 30px) padding-box,
            radial-gradient(circle at 12% 92%, #7a8a4a14 0 10px, transparent 22px) padding-box,
            var(--lw-fibre) padding-box,
            var(--lw-grain) padding-box,
            linear-gradient(var(--lw-card), var(--lw-card)) padding-box,
            linear-gradient(
                    135deg,
                    transparent 27px,
                    var(--lw-thread-faint) 27px 28px,
                    transparent 28px
                )
                border-box,
            linear-gradient(
                    225deg,
                    transparent 27px,
                    var(--lw-thread-faint) 27px 28px,
                    transparent 28px
                )
                border-box,
            linear-gradient(
                    45deg,
                    transparent 27px,
                    var(--lw-thread-faint) 27px 28px,
                    transparent 28px
                )
                border-box,
            linear-gradient(
                    315deg,
                    transparent 27px,
                    var(--lw-thread-faint) 27px 28px,
                    transparent 28px
                )
                border-box,
            linear-gradient(135deg, var(--lw-corner) 34px, transparent 34px) border-box,
            linear-gradient(225deg, var(--lw-corner) 34px, transparent 34px) border-box,
            linear-gradient(45deg, var(--lw-corner) 34px, transparent 34px) border-box,
            linear-gradient(315deg, var(--lw-corner) 34px, transparent 34px) border-box,
            repeating-linear-gradient(180deg, var(--lw-thread) 0 5px, transparent 5px 10px) left 4px
                top 0 / 1.5px 100% no-repeat border-box,
            var(--lw-weave) border-box,
            linear-gradient(180deg, #ffffff10, #00000030) border-box,
            var(--lw-cloth) border-box;
        box-shadow:
            0 1px 0 #ffffff14 inset,
            0 14px 26px -8px #000000c0,
            0 2px 0 #3a1013;
    }

    /* The page's title line: "Order Book" in letterspaced red caps between two engraved
       locomotives, rules running out to the edges, a red double rule under it. */
    .title {
        height: 32px;
        border-bottom: 1px solid var(--lw-red);
        background-image:
            var(--lw-loco), var(--lw-loco-back), linear-gradient(var(--lw-red), var(--lw-red)),
            linear-gradient(var(--lw-red), var(--lw-red));
        background-position:
            calc(50% - 130px) 3px,
            calc(50% + 130px) 3px,
            left 28px center,
            right 28px center;
        background-repeat: no-repeat;
        background-size:
            64px 26px,
            64px 26px,
            calc(50% - 200px) 1px,
            calc(50% - 200px) 1px;
        box-shadow:
            0 3px 0 0 var(--lw-card),
            0 4px 0 0 var(--lw-red);
        color: var(--lw-red-text);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.4em;
        line-height: 33px;
        text-align: center;
        text-transform: uppercase;
    }

    /* The clerk's round stamp, slightly crooked, in thinned red ink, run off the page's top edge
       and under the column heads. */
    .stamp {
        position: absolute;
        top: -8px;
        right: 26px;
        display: grid;
        place-items: center;
        width: 62px;
        height: 62px;
        border-radius: 50%;
        box-shadow:
            inset 0 0 0 2px var(--lw-stamp),
            inset 0 0 0 4px transparent,
            inset 0 0 0 5px var(--lw-stamp-faint);
        color: var(--lw-stamp);
        font: 700 12px/1 var(--lw-figures);
        letter-spacing: 0.08em;
        text-align: center;
        text-transform: uppercase;
        transform: rotate(-11deg);
        -webkit-mask: var(--lw-rough);
        mask: var(--lw-rough);
        pointer-events: none;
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
            --lw-price-font: 15px;
            --lw-act-height: 36px;
            --lw-werk-width: 28px;
            --lw-werk-height: 24px;
            --lw-werk-font: 15px;
        }

        .book {
            border-width: 8px;
        }

        .stamp {
            top: -6px;
            right: 12px;
            width: 50px;
            height: 50px;
            font-size: 10px;
        }
    }

    /* The column heads in red over a red double rule, above the entries. */
    .head {
        position: relative;
        z-index: 1;
        display: grid;
        grid-template-columns:
            var(--lw-c-id) var(--lw-c-orders) var(--lw-c-prices) var(--lw-c-act)
            minmax(0, 1fr);
        height: 40px;
        border-bottom: var(--lw-rule);
        background: var(--lw-order-rules);
        color: var(--lw-red-text);
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .head .orders-head {
        font-size: 9.5px;
        letter-spacing: 0.02em;
    }

    .head > * {
        display: flex;
        align-items: center;
        min-width: 0;
    }

    .head > * + * {
        border-left: var(--lw-feint);
    }

    .head > .price-heads {
        border-left: var(--lw-rule);
    }

    /* Drawn, not a border, so the seat columns keep their width. */
    .head > .seat-heads {
        border-left: 0;
        background: var(--lw-rule-drawn);
    }

    .orders-head {
        display: grid;
        grid-template-columns:
            calc(var(--lw-strip-height) * 40 / 41) calc(var(--lw-strip-height) * 163 / 41)
            calc(var(--lw-strip-height) * 15 / 41) 1fr;
        align-items: center;
        white-space: nowrap;
    }

    .orders-head > span {
        overflow: hidden;
        padding-left: 3px;
        text-overflow: ellipsis;
    }

    .orders-head .cust {
        grid-column: 4;
    }

    .orders-head .lead {
        display: none;
    }

    .price-heads {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        align-items: center;
        text-align: center;
    }

    .price-heads span {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1px;
        font-size: 9px;
        letter-spacing: 0.02em;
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
        font-weight: 800;
    }

    .seat-heads {
        display: grid;
        grid-template-columns: repeat(var(--lw-seats), minmax(0, 1fr));
        align-self: stretch;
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

    .seat-head + .seat-head {
        border-left: var(--lw-feint);
    }

    .seat-head.me {
        background: var(--lw-mine);
    }

    .chip {
        --lw-chip-font: var(--lw-figures);
        display: inline-flex;
        border-radius: 50%;
    }

    .chip.now {
        box-shadow:
            0 0 0 2px var(--lw-card),
            0 0 0 4px var(--seat-ring);
    }

    .word {
        overflow: hidden;
        max-width: 100%;
        color: var(--lw-ink);
        font-size: 11px;
        font-weight: 400;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .word.now {
        font-weight: 700;
    }

    /* Tablet: narrower seat columns, so a head's word may take two lines. */
    @container lw-table (width < 860px) {
        .head {
            height: 48px;
        }

        /* The Initial box is too narrow for its word: one label runs over it and the Existing
           Orders. */
        .head .orders-head {
            font-size: 9px;
            letter-spacing: 0.02em;
        }

        .orders-head > span {
            padding-left: 3px;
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

    /* A planned upgrade: a dashed brass bracket from the werk it moves out of down to the werk it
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
        font-family: var(--lw-figures);
        font-size: 13px;
        font-weight: 700;
        white-space: nowrap;
        transform: translateY(-50%);
    }

    /* Phone: the narrow grid of the rows in a slimmer book with a slimmer title line; 30 px heads
       under the turn strip on the desk, both kept on screen. */
    @container lw-table (width < 520px) {
        .board {
            --lw-strip-height: 41px;
            --lw-tile-size: 28px;
            --lw-turn-strip: 40px;
            /* The head's and every row's columns: the tile 32, the orders, the one price, a werk
               column per seat and the action. The orders take the strip's whole width drawn 41 px
               tall (its view is 129 by 59.45 units), so each order die keeps its 18 px place: on
               a phone narrower than 390 px the werk columns give way first, from 124 px down to
               20 px a seat (18 under 360 px), and the action from 72 px down to 62, as wide as
               Develop. Only past that do the orders narrow, so nothing leaves the row. */
            --lw-phone-price: 34px;
            --lw-phone-seats: calc(var(--lw-seats) * 20px);
            --lw-phone-gap: 3px;
            --lw-phone-columns: 32px
                minmax(
                    max(
                        0px,
                        min(
                            var(--lw-strip-height) * 129 / 59.45,
                            100% - 32px - var(--lw-phone-price) - var(--lw-phone-seats) - 62px - 4 *
                                var(--lw-phone-gap)
                        )
                    ),
                    1fr
                )
                var(--lw-phone-price) minmax(var(--lw-phone-seats), 124px) minmax(62px, 72px);
        }

        .book {
            border-width: 7px;
        }

        .title {
            height: 22px;
            border-bottom: var(--lw-rule);
            background-position:
                calc(50% - 82px) 3px,
                calc(50% + 82px) 3px,
                left 10px center,
                right 10px center;
            background-size:
                40px 16px,
                40px 16px,
                calc(50% - 112px) 1px,
                calc(50% - 112px) 1px;
            box-shadow: none;
            font-size: 9px;
            font-weight: 600;
            letter-spacing: 0.3em;
            line-height: 23px;
        }

        .head {
            position: sticky;
            top: var(--lw-turn-strip);
            z-index: 2;
            grid-template-columns: var(--lw-phone-columns);
            column-gap: var(--lw-phone-gap);
            height: 30px;
            padding: 0 2px 0 3px;
            border-bottom: 1px solid var(--lw-red);
            background: var(--lw-grain), var(--lw-card);
        }

        .head > * + *,
        .head > .price-heads {
            border-left: 0;
        }

        .head > .seat-heads {
            background: none;
        }

        .orders-head {
            display: block;
            overflow: hidden;
            font-size: 9.5px;
            letter-spacing: 0.04em;
            text-overflow: ellipsis;
        }

        .price-head {
            justify-content: flex-end;
            padding-right: 4px;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.04em;
        }

        .seat-head {
            flex-direction: row;
            align-self: stretch;
        }

        .seat-head + .seat-head {
            border-left: 0;
        }

        .chip.now {
            box-shadow:
                0 0 0 2px var(--lw-card),
                0 0 0 3.5px var(--seat-ring);
        }

        /* The turn strip lies on the desk: the seats' chips edged in light so the darkest seat
           still shows, the acting seat ringed in its colour, the round on a brass plate. */
        .turn-strip {
            position: sticky;
            top: 0;
            z-index: 3;
            display: flex;
            align-items: center;
            gap: 8px;
            height: var(--lw-turn-strip);
            padding: 0 10px 0 6px;
            background:
                var(--lw-steel), linear-gradient(180deg, var(--lw-desk-top), var(--lw-desk));
            color: var(--lw-on-desk-quiet);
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
            gap: 5px;
            font-size: 13px;
            white-space: nowrap;
        }

        .turn-strip li.now {
            color: var(--lw-on-desk);
            font-weight: 700;
        }

        .turn-strip .chip {
            box-shadow: 0 0 0 1.5px var(--lw-desk-line);
        }

        .turn-strip .chip.now {
            box-shadow:
                0 0 0 2px var(--lw-desk),
                0 0 0 4px var(--seat-ring),
                0 0 0 5.5px var(--lw-desk-line);
        }

        .turn-strip .word {
            max-width: none;
            color: inherit;
            font-size: inherit;
            font-weight: inherit;
            white-space: nowrap;
        }

        .round {
            flex: none;
            padding: 1px 8px;
            border-radius: 3px;
            background: var(--lw-plate);
            box-shadow:
                inset 0 1px 0 var(--lw-plate-light),
                0 0 0 1px var(--lw-plate-edge);
            color: var(--lw-on-plate);
            font-family: var(--lw-figures);
            font-size: 13px;
            font-weight: 700;
            letter-spacing: 0.04em;
            text-shadow: 0 1px 0 var(--lw-plate-shadow);
        }
    }

    /* A phone narrower than 360 px: a 4 px cover, a 28 px price column, 2 px gaps and werk
       columns down to 18 px a seat, so the order dice keep their places. */
    @container lw-table (width < 360px) {
        .board {
            --lw-phone-price: 28px;
            --lw-phone-seats: calc(var(--lw-seats) * 18px);
            --lw-phone-gap: 2px;
        }

        .book {
            border-width: 4px;
        }
    }
</style>
