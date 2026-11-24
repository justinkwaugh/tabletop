<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let {
        railroadId,
        choice
    }: {
        railroadId: RailroadId
        // A certificate to choose: what it is called, the line under it, and the press.
        choice?: { label: string; note: string; onchoose: () => void }
    } = $props()

    const style = $derived(RAILROAD_STYLE[railroadId])
    const definition = $derived(railroadDefinition(railroadId))
</script>

{#if choice}
    <button type="button" class="choice" aria-label={choice.label} onclick={choice.onchoose}>
        <span class="face" style:background={style.fill} style:color={style.text}
            >{definition.shortName}</span
        >
        <span class="note">{choice.note}</span>
    </button>
{:else}
    <div class="big" style:background={style.fill} style:color={style.text}>
        <div class="inner">
            <span class="short">{definition.shortName}</span>
            <span class="name">{definition.name}</span>
            <span class="one">One share</span>
        </div>
    </div>
{/if}

<style>
    .big {
        flex: none;
        width: 170px;
        height: 98px;
        border-radius: 4px;
        padding: 5px;
    }

    .inner {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        height: 100%;
        border: 1.5px solid currentColor;
        text-align: center;
    }

    .short {
        font-size: 26px;
        font-weight: 800;
        letter-spacing: 0.08em;
        line-height: 1.1;
    }

    .name {
        padding: 0 4px;
        font-size: 10px;
    }

    .one {
        margin-top: 4px;
        font-size: 10px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
    }

    .choice {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        border: 2px dashed var(--pr-gold);
        border-radius: 6px;
        padding: 4px;
        background: var(--pr-gold-fill);
        color: var(--pr-ink);
        cursor: pointer;
    }

    .face {
        display: block;
        width: 58px;
        height: 34px;
        outline: 1px solid var(--pr-ink-soft);
        border: 2px solid var(--pr-panel);
        font-weight: 800;
        letter-spacing: 0.05em;
        line-height: 30px;
        text-align: center;
    }

    .note {
        margin-top: 2px;
        color: var(--pr-ink-soft);
        font-size: 11px;
    }

    @media (max-width: 639px) {
        .big {
            width: 120px;
            height: 72px;
        }

        .short {
            font-size: 20px;
        }

        .name {
            font-size: 8px;
        }
    }
</style>
