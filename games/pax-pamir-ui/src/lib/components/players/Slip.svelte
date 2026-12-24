<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Capability } from '@tabletop/pax-pamir'

    let {
        children,
        capability,
        awake = false,
        chosen = false,
        receding = false
    }: {
        children: Snippet
        capability?: Capability
        awake?: boolean
        chosen?: boolean
        receding?: boolean
    } = $props()
</script>

<div class="slip" class:awake class:chosen class:receding data-capability={capability}>
    {@render children()}
</div>

<style>
    .slip {
        position: relative;
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        min-height: 27px;
        padding: 0 5px 0 7px;
        border-radius: 3px;
        background: var(--pp-wool-high);
        color: var(--pp-dim);
        font-size: 12.5px;
        line-height: 1;
        letter-spacing: -0.015em;
        white-space: nowrap;
    }
    @media (pointer: coarse) {
        .slip {
            min-height: 34px;
        }
    }
    .awake {
        background: var(--pp-paper);
        color: var(--pp-ink);
        font-weight: 700;
    }
    .chosen {
        box-shadow: 0 0 0 3px var(--pp-ivory);
    }
    .receding::after {
        content: '';
        position: absolute;
        inset: 0;
        z-index: 3;
        border-radius: 3px;
        background: rgb(29 22 25 / 0.5);
        pointer-events: none;
    }
</style>
