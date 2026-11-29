<script lang="ts">
    import { railroadDefinition, type RailroadId } from '@tabletop/wabash-cannonball'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { railroadId, size = 'large' }: { railroadId: RailroadId; size?: 'large' | 'small' } =
        $props()

    const style = $derived(RAILROAD_STYLE[railroadId])
</script>

<span
    class="certificate {size}"
    style:background={style.fill}
    style:color={style.text}
    data-railroad={railroadId}
>
    <span class="frame">
        <span class="short">{style.short}</span>
        {#if size === 'large'}
            <span class="name">{railroadDefinition(railroadId).name}</span>
            <span class="share">One share</span>
        {/if}
    </span>
</span>

<style>
    .certificate {
        display: inline-flex;
        padding: 4px;
        border: 1.5px solid var(--wc-ink);
        border-radius: 6px;
    }

    .frame {
        display: flex;
        flex: 1;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        border: 1.5px solid currentColor;
        border-radius: 3px;
        text-align: center;
    }

    .large {
        width: 170px;
        height: 92px;
    }

    .large .short {
        font-size: 26px;
        font-weight: 800;
        line-height: 1.1;
    }

    .name {
        font-size: 11px;
        font-weight: 600;
    }

    .share {
        margin-top: 3px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
    }

    .small {
        width: 64px;
        height: 40px;
        padding: 3px;
    }

    .small .short {
        font-size: 15px;
        font-weight: 800;
    }

    @media (max-width: 639px) {
        .large {
            width: 132px;
            height: 76px;
        }

        .large .short {
            font-size: 22px;
        }
    }
</style>
