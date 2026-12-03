<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { railroadId }: { railroadId: RailroadId } = $props()

    const style = $derived(RAILROAD_STYLE[railroadId])
</script>

<!-- The share at auction: a box in the railroad's colour with its short name and "one share". -->
<div class="cert" style:background={style.fill} style:color={style.text}>
    <b class="short">{railroadDefinition(railroadId).shortName}</b>
    <small>one share</small>
</div>

<style>
    .cert {
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 92px;
        height: 44px;
        border: 1px solid var(--pr-frame);
        border-radius: 6px;
        line-height: 1.05;
    }

    .short {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 19px;
        font-weight: 700;
        letter-spacing: 0.04em;
    }

    .cert small {
        font-size: 10.5px;
        white-space: nowrap;
    }

    @media (max-width: 639px) {
        .cert {
            width: 70px;
            height: 40px;
        }

        .short {
            font-size: 16px;
        }
    }
</style>
