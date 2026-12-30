<script lang="ts">
    import { ReadArrow, type ReadPlace } from '$lib/model/readPlace.js'

    let {
        arrows,
        dots,
        at,
        of,
        onStep
    }: {
        arrows: NonNullable<ReadPlace['arrows']>
        dots?: ReadPlace['dots']
        at: number
        of: number
        onStep: (by: 1 | -1) => void
    } = $props()

    const Arrows = [
        { by: -1, label: 'The piece before', line: 'M13 3 L6 10 L13 17' },
        { by: 1, label: 'The next piece', line: 'M7 3 L14 10 L7 17' }
    ] as const
</script>

{#each Arrows as { by, label, line }, side (by)}
    <button
        type="button"
        class="arrow"
        style:left="{arrows[side].x}px"
        style:top="{arrows[side].y}px"
        style:width="{ReadArrow}px"
        style:height="{ReadArrow}px"
        aria-label={label}
        data-read-step={by}
        onclick={() => onStep(by)}
    >
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path
                d={line}
                fill="none"
                stroke="currentColor"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
            ></path>
        </svg>
    </button>
{/each}
{#if dots}
    <span
        class="dots"
        style:left="{dots.x - dots.width / 2}px"
        style:top="{dots.y}px"
        style:width="{dots.width}px"
        aria-hidden="true"
        data-read-dots
    >
        {#each { length: of } as _, one (one)}
            <span class="dot" class:on={one === at} data-read-dot={one === at ? 'on' : ''}></span>
        {/each}
    </span>
{/if}

<style>
    .arrow {
        position: absolute;
        display: grid;
        border: 1px solid var(--feudum-gilt);
        border-radius: 50%;
        background: var(--feudum-surface-raised);
        box-shadow: 0 3px 10px color-mix(in srgb, var(--feudum-halo) 55%, transparent);
        color: var(--feudum-text);
        place-items: center;
        pointer-events: auto;
    }

    .dots {
        position: absolute;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
        padding: 6px 4px;
        transform: translateY(-100%);
        border-radius: 14px;
        background: var(--feudum-surface);
        pointer-events: none;
    }

    .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: color-mix(in srgb, var(--feudum-text-muted) 60%, var(--feudum-surface));
    }

    .dot.on {
        background: var(--feudum-accent-light);
    }
</style>
