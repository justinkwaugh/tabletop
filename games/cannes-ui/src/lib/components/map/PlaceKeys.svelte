<script lang="ts">
    import { HEX_HEIGHT, hexCenter, type Box } from '$lib/map/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { pressedBy } from '../pressedBy.js'
    import { ICONS, type IconName } from '../ui/Icon.svelte'

    let { box, scale }: { box: Box; scale: number } = $props()

    const session = getGameSession()
    const { site } = $derived(session)
    const canTurn = $derived(session.siteTurns.length > 1)

    const KEY = 48
    const size = $derived(KEY / scale)
    const at = $derived.by(() => {
        if (!site) return undefined
        const { x, y } = hexCenter(site.hex)
        const below = y < box.y + box.height / 2
        const away = HEX_HEIGHT / 2 + size * 0.62
        const half = size * (canTurn ? 1.12 : 0.54)
        const inside = Math.min(Math.max(x, box.x + half), box.x + box.width - half)
        return { x: inside, y: below ? y + away : y - away }
    })
</script>

{#snippet key(x: number, label: string, icon: IconName, main: boolean, press: () => void)}
    <g
        class="key"
        class:main
        role="button"
        tabindex="0"
        aria-label={label}
        transform="translate({x.toFixed(2)} 0) scale({(size / KEY).toFixed(4)})"
        onclick={press}
        onkeydown={pressedBy(press)}
    >
        <title>{label}</title>
        <circle r={KEY / 2 - 1.5}></circle>
        <path d={ICONS[icon]} transform="translate(-12 -12)"></path>
    </g>
{/snippet}

{#if at}
    <g transform="translate({at.x.toFixed(2)} {at.y.toFixed(2)})">
        {#if canTurn}
            {@render key(-size * 0.58, 'Turn the tile', 'turn', false, () => session.turnSite())}
        {/if}
        {@render key(
            canTurn ? size * 0.58 : 0,
            session.closesTurn ? 'Lay the tile and end your turn' : 'Lay the tile',
            'check',
            true,
            () => session.confirmSite()
        )}
    </g>
{/if}

<style>
    .key {
        cursor: pointer;
        pointer-events: all;
    }

    .key:focus-visible {
        outline: none;
    }

    circle {
        fill: var(--cn-paper);
        stroke: var(--cn-ink);
        stroke-width: 2.5;
    }

    .main circle {
        fill: var(--cn-gold);
    }

    .key:focus-visible circle {
        stroke: #fff;
        stroke-width: 4;
    }

    path {
        fill: none;
        stroke: var(--cn-ink);
        stroke-width: 3;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
</style>
