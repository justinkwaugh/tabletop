<script lang="ts">
    import {
        DIMENSION_NAMES,
        type Dimension,
        type ExpectationsReport
    } from '@tabletop/horseless-carriage'
    import TrackPlate from '$lib/research/TrackPlate.svelte'
    import { PLATE, POINTER_ROOM } from '$lib/research/trackShape.js'

    // The track that leaves the market, and the one that takes its place.
    let { report }: { report: ExpectationsReport } = $props()
</script>

{#snippet track(dimension: Dimension)}
    <svg viewBox="0 {-POINTER_ROOM} {PLATE.width} {PLATE.height + POINTER_ROOM}">
        <TrackPlate {dimension} still />
    </svg>
{/snippet}

<div class="stage">
    <section>
        <p>
            <b class="out">Out</b><span class="hc-print"
                >{DIMENSION_NAMES[report.scrapped]} leaves the market. Its minimum is now {report.minimum}.</span
            >
        </p>
        {@render track(report.scrapped)}
    </section>
    <section>
        <p>
            <b>In</b><span class="hc-print"
                >{DIMENSION_NAMES[report.introduced]} enters the market.</span
            >
        </p>
        {@render track(report.introduced)}
    </section>
</div>

<style>
    .stage {
        container: expectations / size;
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 5cqh;
        align-items: center;
        justify-content: center;
        min-height: 0;
    }

    section {
        width: min(100cqw - 10px, 660px, (50cqh - 80px) * 3.86);
    }

    svg {
        display: block;
        width: 100%;
    }

    p {
        display: flex;
        gap: 18px;
        align-items: center;
        margin: 0 0 17px;
        font-size: 21px;
        line-height: 1.25;
    }

    b {
        flex: none;
        padding: 0 16px 3px;
        border: 4px solid var(--hc-ink);
        border-radius: 7px;
        font-family: var(--hc-display);
        font-size: 44px;
        font-weight: 400;
        line-height: 1.2;
        color: var(--hc-ink);
        background: var(--hc-gold);
    }

    .out {
        color: var(--hc-cream);
        background: var(--hc-ink);
    }

    @container game (width < 780px) {
        .stage {
            gap: 3cqh;
        }

        section {
            width: min(100cqw - 4px, (50cqh - 48px) * 3.86);
        }

        p {
            gap: 8px;
            margin-bottom: 5px;
            font-size: 15.5px;
            line-height: 1.15;
        }

        b {
            padding: 0 8px 2px;
            border-width: 2.5px;
            font-size: 20px;
        }
    }
</style>
