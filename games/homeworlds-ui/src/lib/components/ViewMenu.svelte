<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The board's views in one chip in its top right corner, where on an upright phone the Bank
    // and the far homeworld leave room: the three chips by the zoom controls covered a piece or a
    // name in some positions. Open, it stays open while views are switched, and closes on a tap
    // anywhere else or Escape.
    const session = getGameSession()
    const uid = $props.id()
    const menuId = `hw-view-menu-${uid}`

    let open = $state(false)

    const views = $derived([
        {
            label: 'Top-down view',
            on: session.topDownView,
            toggle: () => session.toggleTopDownView(),
            icon: 'top-down'
        },
        {
            label: 'Map turned 45°',
            on: session.wideMap,
            toggle: () => session.toggleWideMap(),
            icon: 'angle'
        },
        {
            label: 'Far side',
            on: session.turned,
            toggle: () => session.toggleTurned(),
            icon: 'turn'
        }
    ] as const)

    // While open, a press outside the menu or Escape closes it. Escape is heard on its way down,
    // before full screen's own handler, which stops it at the dialog; claimed here, it leaves full
    // screen open, and a second Escape closes that.
    const closeOutside: Attachment<HTMLElement> = (node) => {
        if (!open) return
        const press = (event: PointerEvent) => {
            if (!(event.target instanceof Node) || !node.contains(event.target)) open = false
        }
        const key = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return
            event.preventDefault()
            open = false
        }
        document.addEventListener('pointerdown', press, true)
        window.addEventListener('keydown', key, true)
        return () => {
            document.removeEventListener('pointerdown', press, true)
            window.removeEventListener('keydown', key, true)
        }
    }
</script>

{#snippet icon(name: 'top-down' | 'angle' | 'turn')}
    {#if name === 'top-down'}
        <!-- A pyramid seen from straight above: a square crossed corner to corner. -->
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M2 2 H14 V14 H2 Z M2 2 L14 14 M14 2 L2 14"></path>
        </svg>
    {:else if name === 'angle'}
        <!-- The map's line laid an eighth of a turn flatter, named by its angle as PÜNCT's 90°. -->
        <span class="angle">45°</span>
    {:else}
        <!-- Half a turn round, to sit on the other player's side. -->
        <svg viewBox="-8 -8 16 16" width="16" height="16" aria-hidden="true">
            <path
                d="M -5.5 -1 A 5.5 5.5 0 0 1 4.5 -3.2 M 2 -5 L 4.8 -3 L 2.2 -0.8 M 5.5 1 A 5.5 5.5 0 0 1 -4.5 3.2 M -2 5 L -4.8 3 L -2.2 0.8"
            ></path>
        </svg>
    {/if}
{/snippet}

<!-- A view on marked as a radio button is, by a pyramid's face with a small pyramid standing in
     it, lit on its left as the pieces are. -->
{#snippet mark(on: boolean)}
    <svg class="mark" class:on viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        <path class="well" d="M10 1.4 L19 17.6 H1 Z"></path>
        <g class="pip">
            <path class="lit" d="M10 5.9 L4.4 15.2 H11.8 Z"></path>
            <path class="shade" d="M10 5.9 L11.8 15.2 H15.6 Z"></path>
        </g>
    </svg>
{/snippet}

<div class="view-menu" {@attach closeOutside}>
    <button
        type="button"
        class="chip"
        aria-label="View options"
        title="View options"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onclick={() => (open = !open)}
    >
        <!-- Sliders, as card territory's view options, in the zoom controls' frame. -->
        <svg class="sliders" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M3.5 6 H20.5 M3.5 12 H20.5 M3.5 18 H20.5"></path>
            <circle class="knob" cx="8" cy="6" r="2.3"></circle>
            <circle class="knob" cx="16" cy="12" r="2.3"></circle>
            <circle class="knob" cx="11" cy="18" r="2.3"></circle>
        </svg>
    </button>
    {#if open}
        <div id={menuId} class="menu" role="menu" aria-label="View options">
            {#each views as view (view.label)}
                <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={view.on}
                    class="item"
                    onclick={view.toggle}
                >
                    <span class="glyph" aria-hidden="true">{@render icon(view.icon)}</span>
                    <span class="label">{view.label}</span>
                    {@render mark(view.on)}
                </button>
            {/each}
        </div>
    {/if}
</div>

<style>
    .view-menu {
        position: absolute;
        top: 2px;
        right: 0;
        z-index: 10;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 6px;
    }

    /* Dressed as the zoom controls below it, from the same properties and fallbacks. */
    .chip,
    .menu {
        border: var(--zoom-controls-border, 2px solid oklch(0.373 0.034 259.733));
        border-radius: var(--zoom-controls-radius, 8px);
        background: var(--zoom-controls-background, rgb(0 0 0 / 0.7));
        box-shadow: var(--zoom-controls-shadow, none);
        color: var(--zoom-controls-color, oklch(0.872 0.01 258.338));
    }

    /* No bigger than one of the old view toggles, 30 high: the zoom controls' frame round a
       smaller icon. */
    .chip {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 3px 6px;
    }

    .chip[aria-expanded='true'] {
        color: white;
    }

    svg {
        display: block;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.4;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    svg .knob {
        fill: currentColor;
    }

    .sliders {
        stroke-width: 1.5;
    }

    /* A little darker than the chip, so its words read over the pieces under it. */
    .menu {
        display: flex;
        flex-direction: column;
        min-width: 180px;
        padding: 4px;
        background: rgb(0 0 0 / 0.85);
        font-size: 14px;
    }

    .item {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 40px;
        padding: 0 10px;
        border-radius: 7px;
        text-align: left;
    }

    .glyph {
        display: flex;
        justify-content: center;
        width: 22px;
        color: var(--hw-ink-quiet);
    }

    .item[aria-checked='true'] .glyph {
        color: var(--hw-ink);
    }

    .angle {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0;
    }

    .label {
        flex: 1;
    }

    /* Off, an empty well in the table's quiet ink; on, its rim in the board's mark colour with a
       faint wash inside, and the pip grown into it. */
    .mark {
        flex-shrink: 0;
        overflow: visible;
    }
    .mark .well {
        fill: transparent;
        stroke-linejoin: round;
        stroke: var(--hw-ink-quiet);
        stroke-width: 1.6;
        transition:
            stroke 120ms,
            fill 120ms;
    }
    .mark.on .well {
        fill: color-mix(in srgb, var(--hw-toggle-on) 14%, transparent);
        stroke: var(--hw-toggle-on);
    }
    .mark .pip {
        fill: var(--hw-toggle-on);
        stroke: none;
        opacity: 0;
        transform: scale(0.4);
        transform-box: fill-box;
        transform-origin: center;
        transition:
            opacity 120ms,
            transform 120ms;
    }
    .mark .pip .lit {
        fill: color-mix(in srgb, var(--hw-toggle-on) 75%, white);
    }
    .mark .pip .shade {
        fill: color-mix(in srgb, var(--hw-toggle-on) 60%, #0b2a40);
    }
    .mark.on .pip {
        opacity: 1;
        transform: none;
    }

    @media (prefers-reduced-motion: reduce) {
        .mark .well,
        .mark .pip {
            transition: none;
        }
    }

    /* Only where a pointer really hovers: on touch, a tap would leave the hover stuck on. */
    @media (hover: hover) {
        .chip:hover {
            color: white;
        }
        .item:hover {
            background: rgb(255 255 255 / 0.08);
        }
    }
</style>
