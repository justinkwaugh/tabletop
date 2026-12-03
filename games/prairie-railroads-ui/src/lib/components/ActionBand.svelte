<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import CounterStrip from './CounterStrip.svelte'

    let {
        railroadId,
        children,
        end
    }: {
        // The railroad the band is for; a plain prompt has none.
        railroadId?: RailroadId
        children: Snippet
        // What sits at the right, just before the counters.
        end?: Snippet
    } = $props()

    const fill = $derived(railroadId ? RAILROAD_STYLE[railroadId].fill : 'var(--pr-slate)')
    const ink = $derived(railroadId ? RAILROAD_STYLE[railroadId].band : 'var(--pr-on-lit)')
</script>

<!-- One band: the railroad's colour while building or choosing for one, slate for a plain prompt,
     with the counters at its right end. -->
<div class="band" style:--band={fill} style:--band-ink={ink}>
    {@render children()}
    <span class="gap"></span>
    {@render end?.()}
    <CounterStrip inBand />
</div>

<style>
    .band {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
        min-height: 34px;
        box-sizing: border-box;
        padding: 4px 6px 4px 12px;
        border-radius: 8px 8px 3px 3px;
        background: var(--band);
        color: var(--band-ink);
    }

    .gap {
        flex: 1 1 0;
    }

    .band :global(.short) {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 19px;
        font-weight: 700;
        letter-spacing: 0.04em;
    }

    .band :global(.prompt) {
        margin: 0;
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 17px;
        font-weight: 700;
    }

    .band :global(.terms) {
        font-size: 13px;
        font-style: italic;
        font-variant: small-caps;
        letter-spacing: 0.03em;
    }

    .band :global(.high) {
        font-size: 14px;
        white-space: nowrap;
    }

    .band :global(.high b) {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 16px;
    }

    @media (max-width: 639px) {
        .band {
            gap: 2px 10px;
            padding: 4px 6px 4px 10px;
        }

        .band :global(.short) {
            font-size: 17px;
        }

        .band :global(.prompt) {
            font-size: 15.5px;
        }

        .band :global(.terms) {
            font-size: 12px;
            letter-spacing: 0;
        }
    }
</style>
