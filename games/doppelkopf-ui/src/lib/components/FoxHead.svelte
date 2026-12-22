<script lang="ts">
    import type { CaughtFox } from '$lib/utils/wonCards.js'

    // A caught fox: orange and white when it was the other side's, an outline while its side is
    // not yet known.
    let { kind }: { kind: CaughtFox } = $props()
    const known = $derived(kind === 'opposing')
    const label = $derived(
        known ? 'Fox caught from the other side' : 'Fox caught; whose side is not yet known'
    )
</script>

<svg class="fox" class:known viewBox="0 0 24 24" role="img" aria-label={label}>
    <title>{label}</title>
    {#if known}
        <path class="ear" d="M3 2 L10 8 L4 12 Z" />
        <path class="ear" d="M21 2 L14 8 L20 12 Z" />
        <path class="head" d="M3 9 L12 7 L21 9 L19.5 15 L12 22 L4.5 15 Z" />
        <path class="cheek" d="M4.5 15 L9.5 14 L12 18 L14.5 14 L19.5 15 L12 22 Z" />
        <circle class="feature" cx="8.7" cy="11.6" r="1" />
        <circle class="feature" cx="15.3" cy="11.6" r="1" />
        <circle class="feature" cx="12" cy="21" r="1.2" />
    {:else}
        <path
            class="silhouette"
            d="M3 2 L9.5 7.55 L12 7 L14.5 7.55 L21 2 L19.5 15 L12 22 L4.5 15 Z"
        />
    {/if}
</svg>

<style>
    .fox {
        width: 20px;
        height: 20px;
        flex-shrink: 0;
    }

    .silhouette {
        fill: none;
        stroke: #f1e7cf;
        stroke-width: 1.5;
        stroke-linejoin: round;
    }

    .known .ear,
    .known .head,
    .known .cheek {
        stroke-width: 1.4;
        stroke-linejoin: round;
    }

    .known .ear,
    .known .head {
        fill: #e8742a;
        stroke: #7a3410;
    }

    .known .cheek {
        fill: #fff7ec;
        stroke: #7a3410;
    }

    .known .feature {
        fill: #2a1a10;
    }
</style>
