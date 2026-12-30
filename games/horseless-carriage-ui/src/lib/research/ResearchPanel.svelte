<script lang="ts">
    import {
        ASSEMBLY,
        Axis,
        DIMENSION_NAMES,
        RESEARCH_TRACKS,
        STATIONS,
        STATION_NAMES,
        StationType,
        hasAssemblyClock,
        hasResearchClock,
        type Dimension,
        type ResearchMove
    } from '@tabletop/horseless-carriage'
    import BeltGroup from '$lib/components/BeltGroup.svelte'
    import Step from '$lib/components/Step.svelte'
    import { stationArt } from '$lib/images/stationArt.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ClockMark from '$lib/pieces/ClockMark.svelte'
    import SpecChip from '$lib/pieces/SpecChip.svelte'
    import { counted } from '$lib/words/counted.js'

    const session = getGameSession()
    const { research } = session

    // In the order of the plates on the wall.
    const dimensions: Dimension[] = $derived.by(() => {
        const { tracks } = session.gameState
        return [tracks[Axis.Bottom], tracks[Axis.Left], ...tracks.offBoard]
    })
    const own = $derived(session.me ?? session.host)
    const cell = $derived(session.compact ? 15 : 17)

    type OwnStep = {
        track: ResearchMove['track']
        level: number
        station: StationType
        gain: string
        hasClock: boolean
    }

    /** What the player can build after their own next step on a track. */
    function stepOn(dimension: Dimension): OwnStep | undefined {
        const level = own.level(dimension) + 1
        const station = RESEARCH_TRACKS[dimension].find((space) => space.level === level)?.station
        return (
            station && {
                track: dimension,
                level,
                station,
                gain: STATION_NAMES[station],
                hasClock: hasResearchClock(level)
            }
        )
    }

    const assemblyStep: OwnStep | undefined = $derived.by(() => {
        if (research.isLast(own.playerId, ASSEMBLY)) return undefined
        const level = own.assembly + 1
        return {
            track: ASSEMBLY,
            level,
            station: StationType.FamilyLine,
            gain: 'Cars per mainline',
            hasClock: hasAssemblyClock(level)
        }
    })
</script>

{#snippet group(name: string, step: OwnStep | undefined, last = false)}
    <BeltGroup title={step ? name : `${name} is complete`} {last}>
        {#if step}
            {@const { track, level, station } = step}
            {@const move = { ownerId: own.playerId, track }}
            {@const canMove = research.canMove(own.playerId, track)}
            <button
                type="button"
                class="own"
                disabled={!canMove || session.busy}
                aria-label="{name} of {session.getPlayerName(own.playerId)} from {level -
                    1} to {level}"
                title={canMove ? undefined : 'Already moved this year'}
                onclick={() => research.advance(move)}
                onpointerenter={({ pointerType }) => {
                    if (pointerType === 'mouse') research.aim(move)
                }}
                onpointerleave={() => research.release(move)}
                onfocus={({ currentTarget }) => {
                    if (currentTarget.matches(':focus-visible')) research.aim(move)
                }}
                onblur={() => research.release(move)}
            >
                <span class="part">
                    <img
                        src={stationArt(station, own.brand).href}
                        alt=""
                        style:width="{STATIONS[station].width * cell}px"
                        style:height="{STATIONS[station].height * cell}px"
                    />
                    {#if step.hasClock}<span class="clock"><ClockMark size={14} /></span>{/if}
                </span>
                <span class="step">
                    {step.gain}
                    <b
                        >{level - 1}<svg viewBox="0 0 17 12" aria-hidden="true"
                            ><path d="M0 6H14M9 1L14.5 6L9 11"></path></svg
                        >{#if track === ASSEMBLY}<span class="capacity">{level}</span
                            >{:else}<SpecChip dimension={track} value={level} size={27} />{/if}</b
                    >
                </span>
            </button>
        {/if}
    </BeltGroup>
{/snippet}

<Step
    headline={['Advance', 'your', 'research']}
    short="Research"
    prompt="Choose {counted(
        research.left,
        'marker'
    )} to move up: your own below, or any player’s on the tracks."
>
    {#snippet aside()}
        <span class="hc-print"
            >You can also build what enough rivals have researched: one rival if you build first,
            two if you build second, and so on.</span
        >
    {/snippet}
    {#snippet belt()}
        {#each dimensions as dimension (dimension)}
            {@render group(DIMENSION_NAMES[dimension], stepOn(dimension))}
        {/each}
        {@render group('Assembly capacity', assemblyStep, true)}
    {/snippet}
</Step>

<style>
    .own {
        display: flex;
        flex: none;
        gap: 10px;
        align-items: flex-end;
        text-align: left;
        color: var(--hc-on-belt);
    }

    .part {
        position: relative;
        flex: none;
        outline: 1.5px solid var(--hc-on-belt);
    }

    .step {
        display: flex;
        flex-direction: column;
        gap: 5px;
        font-size: 16.5px;
        line-height: 1.05;
        white-space: nowrap;
    }

    .step b {
        display: flex;
        gap: 6px;
        align-items: center;
        font-family: var(--hc-display);
        font-size: 18px;
        font-weight: 400;
    }

    .step svg {
        width: 17px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.6;
    }

    .own img {
        display: block;
        max-width: none;
        border: 1.5px solid #0a0a0a;
    }

    .own:disabled {
        opacity: 0.4;
    }

    .clock {
        position: absolute;
        top: -11px;
        right: -10px;
        display: grid;
        place-items: center;
        width: 25px;
        height: 25px;
        border: 2px solid var(--hc-ink);
        border-radius: 50%;
        color: var(--hc-ink);
        background: var(--hc-gold);
    }

    .capacity {
        display: grid;
        place-items: center;
        width: 27px;
        height: 27px;
        border-radius: 2px;
        font-size: 16px;
        line-height: 1;
        color: var(--hc-ink);
        background: var(--hc-on-belt);
    }

    .own:focus-visible {
        outline: none;
    }

    .own:focus-visible .part {
        outline: 4px solid var(--hc-pick);
    }

    @media (hover: hover) {
        .own:not(:disabled):hover .part {
            outline: 3px solid var(--hc-cream);
        }
    }
</style>
