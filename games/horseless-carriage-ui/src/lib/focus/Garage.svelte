<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import FrontCar from '$lib/pieces/FrontCar.svelte'
    import { ordinal } from '$lib/words/counted.js'
    import { CAR, OPEN, SHUT, carAt, shutterAt } from './garageShape.js'

    // A garage of the order of play, shut until somebody's car stands in it.
    let {
        slot,
        count,
        ownerId,
        isOpen
    }: {
        slot: number
        count: number
        /** Whose car is inside, which is there before the shutter goes up. */
        ownerId: string | null
        isOpen: boolean
    } = $props()
    const session = getGameSession()
    const { focus } = session
    const isFree = $derived(ownerId === null && focus.choosing)
    const name = $derived(ownerId ? session.getPlayerName(ownerId) : undefined)
    const turns = $derived(`builds ${ordinal(slot)}, sells ${ordinal(count - 1 - slot)}`)

    // A name longer than this is set smaller.
    const LONG = 14
    const DOORWAY = 'M14 130V42C14 21 34 13 61 13S108 21 108 42V130Z'
    const SLATS = Array.from({ length: 11 }, (_unused, index) => 21 + index * 9)
</script>

{#snippet building()}
    <span class="number">{slot + 1}</span>
    <svg viewBox="0 0 122 128" aria-hidden="true">
        <path class="wall" d={DOORWAY}></path>
        <path class="bricks" d="M20 52H33M26 60H39M92 44H105M86 52H99M20 84H30M94 80H104"></path>
        <rect class="ground" x="14" y="112" width="94" height="18"></rect>
        <path class="cord" d="M61 12V25"></path>
        <path class="shade" d="M51 31 57 24H65L71 31Z"></path>
        {#if ownerId}
            <g data-car={slot} transform={carAt(CAR.near)}><FrontCar playerId={ownerId} /></g>
        {/if}
        <g data-shutter={slot} transform={shutterAt(isOpen ? OPEN : SHUT)}>
            <g class="shutter">
                <rect class="curtain" x="12" y="8" width="98" height="120"></rect>
                {#each SLATS as y (y)}<path class="slat" d="M12 {y}H110"></path>{/each}
                <rect class="rail" x="12" y="119" width="98" height="9"></rect>
                <rect class="handle" x="52" y="121.500" width="18" height="4" rx="1.500"></rect>
            </g>
        </g>
        <path class="front" fill-rule="evenodd" d="M-2 -2H124V130H-2Z{DOORWAY}"></path>
        <path class="arch" d={DOORWAY}></path>
    </svg>
    <span
        class="step"
        class:long={(name?.length ?? 0) > LONG}
        style:color={ownerId ? session.inkOn(ownerId) : undefined}
        style:background={ownerId ? session.colorOf(ownerId) : undefined}>{name}</span
    >
{/snippet}

{#if isFree}
    <button
        type="button"
        class="garage free"
        disabled={session.busy}
        aria-label="Take garage {slot + 1}: {turns}"
        title="Garage {slot + 1}: {turns}"
        onclick={() => focus.take(slot)}>{@render building()}</button
    >
{:else}
    <div class="garage" title={name ? `${name} ${turns}` : `Garage ${slot + 1}: ${turns}`}>
        {@render building()}
    </div>
{/if}

<style>
    .garage {
        display: flex;
        flex-direction: column;
        width: 100%;
        border: 4px solid var(--hc-ink);
        border-radius: 7px;
        overflow: hidden;
        background: var(--hc-ink);
    }

    .number {
        border-bottom: 4px solid var(--hc-ink);
        font-family: var(--hc-display);
        font-size: clamp(24px, 6cqw, 42px);
        line-height: 1.24;
        text-align: center;
        color: var(--hc-cream);
        background: var(--hc-ink);
    }

    .free .number {
        color: var(--hc-ink);
        background: var(--hc-gold);
    }

    svg {
        display: block;
        width: 100%;
    }

    .wall {
        fill: #cdc4b1;
    }

    .bricks {
        fill: none;
        stroke: #a89e8a;
        stroke-width: 2;
    }

    .ground {
        fill: #8f8675;
    }

    .cord,
    .shade {
        fill: var(--hc-gold);
        stroke: var(--hc-ink);
        stroke-width: 2.2;
        stroke-linejoin: round;
    }

    .shutter {
        transition: translate 0.14s;
    }

    .curtain {
        fill: var(--hc-belt);
    }

    .slat {
        stroke: var(--hc-belt-line);
        stroke-width: 2;
    }

    .rail {
        fill: var(--hc-ink);
        stroke: var(--hc-belt-line);
        stroke-width: 1.5;
    }

    .handle {
        fill: var(--hc-gold);
    }

    .front {
        fill: var(--hc-cream);
    }

    .arch {
        fill: none;
        stroke: var(--hc-ink);
        stroke-width: 4;
    }

    .step {
        height: 29px;
        padding: 0 5px;
        overflow: hidden;
        border-top: 4px solid var(--hc-ink);
        font-size: 16.5px;
        line-height: 24px;
        text-align: center;
        text-overflow: ellipsis;
        white-space: nowrap;
        background: var(--hc-belt);
    }

    .long {
        padding: 0 2px;
        font-size: 14px;
        letter-spacing: -0.02em;
    }

    .free:focus-visible {
        outline: 4px solid var(--hc-pick);
        outline-offset: 2px;
    }

    @media (hover: hover) {
        .free:hover {
            outline: 4px solid var(--hc-pick);
        }

        .free:hover .shutter {
            translate: 0 -11px;
        }
    }

    @container game (width < 780px) {
        .garage {
            border-width: 3px;
        }

        .number {
            border-bottom-width: 3px;
            font-size: 21px;
        }

        .step {
            height: 21px;
            padding: 0 2px;
            border-top-width: 3px;
            font-size: 12.5px;
            line-height: 17px;
        }

        .long {
            font-size: 11.5px;
        }
    }
</style>
