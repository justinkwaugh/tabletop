<script lang="ts">
    import { Pig } from '@tabletop/doppelkopf'
    import { PigNames } from '$lib/utils/pigText.js'

    // Declared Schweine: a pig's head, crowned for Hyperschweine.
    let { pig }: { pig: Pig } = $props()
</script>

<!-- Without the crown the head is lower in the drawing, so the view moves down with it. -->
<svg
    class="pig"
    viewBox={pig === Pig.Hyperschweine ? '0 0 24 24' : '0 2 24 24'}
    role="img"
    aria-label={PigNames[pig]}
>
    <title>{PigNames[pig]}</title>
    <path class="ear" d="M3 6 L10 7 L5 13 Z" />
    <path class="ear" d="M21 6 L14 7 L19 13 Z" />
    <ellipse class="head" cx="12" cy="14.5" rx="8.6" ry="7.8" />
    <circle class="feature" cx="8.4" cy="12.6" r="1.1" />
    <circle class="feature" cx="15.6" cy="12.6" r="1.1" />
    <ellipse class="snout" cx="12" cy="17" rx="4" ry="2.9" />
    <ellipse class="feature" cx="10.6" cy="17" rx="0.8" ry="1.1" />
    <ellipse class="feature" cx="13.4" cy="17" rx="0.8" ry="1.1" />
    {#if pig === Pig.Hyperschweine}
        <path class="crown" d="M7 8 L6 1.5 L9.6 4.2 L12 0.8 L14.4 4.2 L18 1.5 L17 8 Z" />
    {/if}
</svg>

<style>
    .pig {
        width: 22px;
        height: 22px;
        flex-shrink: 0;
    }

    .ear,
    .head,
    .snout,
    .crown {
        stroke: #7a2f38;
        stroke-width: 1.2;
        stroke-linejoin: round;
    }

    .ear,
    .snout {
        fill: #e58a94;
    }

    .head {
        fill: #f7b9bf;
    }

    .crown {
        fill: #f2c94c;
        stroke: #6b4c08;
    }

    .feature {
        fill: #3a1618;
    }
</style>
