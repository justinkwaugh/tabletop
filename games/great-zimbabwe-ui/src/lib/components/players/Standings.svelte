<script lang="ts">
    import { flip } from 'svelte/animate'
    import { seatSettle } from '$lib/animators/seatSettle.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { signed } from '$lib/utils/describe.js'
    import Cattle from '../Cattle.svelte'

    const session = getGameSession()
    const settle = $derived(seatSettle(session.restoredSilently))
    const seats = $derived(session.seats)
</script>

<ul
    class="standings"
    class:tight={seats.length > 3}
    class:crowded={seats.length > 4}
    aria-label="Standings in the order of play"
>
    {#each seats as seat (seat.playerId)}
        <li
            class:active={seat.active}
            animate:flip={settle}
            aria-label="{seat.name}: {seat.margin < 0
                ? `${-seat.margin} points to go`
                : `VR met by ${seat.margin}`}, {seat.points} of VR {seat.requirement}, {seat.cattle} cattle"
        >
            {#if seat.plaque}
                <img class="plaque" src={seat.plaque} alt="" />
            {:else}
                <span
                    class="disc"
                    style:background={seat.colors.fill}
                    style:border-color={seat.colors.outline}
                ></span>
            {/if}
            <b class="gap">{signed(seat.margin)}</b>
            <span class="rest">
                <span class="score">{seat.points}/{seat.requirement}</span>
                <span class="cattle"><Cattle count={seat.cattle} /></span>
            </span>
        </li>
    {/each}
</ul>

<style>
    .standings {
        display: flex;
        margin: 0;
        padding: 4px 8px;
        list-style: none;
        gap: 6px;
        background: var(--gz-char);
        border-bottom: 1px solid var(--gz-edge);
    }
    li {
        display: flex;
        flex: 1 1 0;
        align-items: baseline;
        justify-content: center;
        gap: 6px;
        min-width: 0;
        padding: 2px 4px;
        border: 1.5px solid transparent;
        border-radius: 5px;
        font-size: 13px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }
    li.active {
        border-color: var(--gz-ochre);
        background: var(--gz-earth);
    }
    .plaque {
        width: 22px;
        height: 22px;
        border-radius: 3px;
        object-fit: cover;
        flex-shrink: 0;
        align-self: center;
    }
    .disc {
        width: 12px;
        height: 12px;
        border: 1.5px solid;
        border-radius: 50%;
        flex-shrink: 0;
        align-self: center;
    }
    .gap,
    .cattle {
        font-size: 15px;
    }
    .gap {
        color: var(--gz-ochre);
    }
    .rest {
        display: inline-flex;
        align-items: baseline;
        gap: 6px;
    }
    .score {
        color: var(--gz-bone-dim);
    }
    .cattle {
        color: var(--gz-bone);
        font-weight: 700;
    }
    .cattle :global(svg) {
        margin-left: 0.1em;
    }
    /* Five empires in one row leave little room between them. */
    .crowded {
        gap: 2px;
        padding-inline: 4px;
    }
    .crowded li {
        gap: 4px;
        padding-inline: 2px;
    }
    @media (max-width: 639px) {
        .standings {
            padding: 3px 4px;
            gap: 3px;
        }
        li {
            gap: 4px;
            padding: 2px 3px;
            font-size: 12px;
        }
        .gap,
        .cattle {
            font-size: 14px;
        }
        .rest {
            gap: 5px;
        }
        /* Four or five empires do not fit a row of whole figures, so the totals drop below the gap. */
        .tight li {
            flex-wrap: wrap;
            gap: 0 3px;
            padding: 1px 2px;
            line-height: 1.2;
        }
        .tight .gap {
            align-self: center;
        }
        .tight .rest {
            flex-basis: 100%;
            justify-content: center;
            gap: 4px;
            font-size: 11px;
        }
        .crowded .rest {
            gap: 2px;
            font-size: 10px;
            letter-spacing: -0.02em;
        }
    }
</style>
