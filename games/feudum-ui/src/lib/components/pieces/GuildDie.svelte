<script lang="ts">
    import { GuildById, type GuildId } from '@tabletop/feudum'
    import { RankBadges, type DieRank } from '$lib/model/guildDie.js'
    import { GuildIconPaths } from '$lib/utils/pieceShapes.js'

    let {
        guild,
        rank,
        size = 72,
        phoneSize = Math.min(size, 50),
        picked = false,
        dark = false,
        caption = false,
        named = false,
        small = false
    }: {
        guild: GuildId
        rank?: DieRank
        size?: number
        phoneSize?: number
        picked?: boolean
        dark?: boolean
        caption?: boolean
        named?: boolean
        small?: boolean
    } = $props()
</script>

<span
    class="die-face"
    class:small
    style:--die-desk="{size}px"
    style:--die-phone="{phoneSize}px"
    data-die={guild}
    data-rank={rank}
>
    <span class="die" class:picked class:dark>
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={GuildIconPaths[guild]} fill-rule="evenodd"></path>
        </svg>
        {#if rank}
            <span class="badge" class:none={rank === 'none'} data-badge>{RankBadges[rank]}</span>
        {/if}
    </span>
    {#if caption}
        <span class="caption" class:named data-die-caption>{GuildById[guild].name}</span>
    {/if}
</span>

<style>
    .die-face {
        --die: var(--die-desk);
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
    }

    .die {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: var(--die);
        height: var(--die);
        border: 2px solid var(--feudum-wood-dark);
        border-radius: calc(var(--die) * 0.18);
        background: linear-gradient(145deg, var(--feudum-parchment), var(--feudum-parchment-shade));
        box-shadow:
            inset 0 -3px 0 var(--feudum-parchment-shade),
            0 2px 3px var(--feudum-dim);
        color: var(--feudum-ink);
    }

    .die svg {
        width: 62%;
        height: 62%;
        fill: currentColor;
    }

    .die.picked {
        outline: 4px solid var(--feudum-accent);
        outline-offset: 2px;
    }

    .die.dark {
        background: color-mix(in srgb, var(--feudum-parchment) 45%, var(--feudum-surface));
        box-shadow: none;
    }

    .dark .badge {
        border-color: color-mix(in srgb, var(--feudum-accent) 50%, var(--feudum-surface));
        color: color-mix(in srgb, var(--feudum-accent) 50%, var(--feudum-surface));
    }

    .badge {
        position: absolute;
        right: -7px;
        bottom: -7px;
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: calc(var(--die) * 0.36);
        height: calc(var(--die) * 0.36);
        padding: 0 3px;
        border: 2px solid var(--feudum-accent);
        border-radius: 999px;
        background: var(--feudum-surface-raised);
        color: var(--feudum-accent);
        font-size: calc(var(--die) * 0.21);
        font-weight: 700;
        line-height: 1;
    }

    .badge.none {
        border-color: var(--feudum-text-muted);
        color: var(--feudum-text-muted);
    }

    .caption {
        font-size: 0.75rem;
        line-height: 1;
        color: var(--feudum-text-muted);
    }

    .die-face.small {
        width: 44px;
        height: 44px;
        justify-content: center;
    }

    .small .badge {
        right: -3px;
        bottom: -3px;
    }

    .small .caption {
        display: none;
    }

    @media (width < 40rem), (max-height: 520px) and (orientation: landscape) {
        .die-face {
            --die: var(--die-phone);
        }

        .caption:not(.named) {
            display: none;
        }
    }
</style>
