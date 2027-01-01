<script lang="ts">
    import { tick } from 'svelte'

    interface ZoomButton {
        readonly press: () => void
        readonly spent: boolean
    }

    let {
        plus,
        minus,
        held,
        greyed,
        aside,
        full,
        open
    }: {
        plus: ZoomButton
        minus: ZoomButton
        held: boolean
        greyed: boolean
        aside: boolean
        full: boolean
        open: () => void
    } = $props()

    let opener = $state<HTMLButtonElement>()

    export async function focusOpener() {
        await tick()
        opener?.focus({ preventScroll: true })
    }
</script>

{#snippet icon(path: string)}
    <svg width="24" height="24" fill="none" viewBox="0 0 24 24" aria-hidden="true">
        <path
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d={path}
        ></path>
    </svg>
{/snippet}

{#snippet zoom(name: string, { press, spent }: ZoomButton, path: string)}
    <button
        type="button"
        aria-label={name}
        aria-disabled={held ? 'true' : undefined}
        class:off={spent || (held && greyed)}
        onclick={(event) => {
            if (held) {
                // Spent here: it ends nothing that a press on the table would.
                event.stopPropagation()
            } else {
                press()
            }
        }}
    >
        {@render icon(path)}
    </button>
{/snippet}

<div class="zoom-row" class:full class:aside data-zoom-row>
    {@render zoom(
        'Zoom in',
        plus,
        'm21 21-3.5-3.5M10 7v6m-3-3h6m4 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z'
    )}
    {@render zoom('Zoom out', minus, 'm21 21-3.5-3.5M7 10h6m4 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z')}
    {#if !full}
        <button type="button" aria-label="Enter full screen" bind:this={opener} onclick={open}>
            {@render icon(
                'M4.5 9V4.5M4.5 4.5H9M4.5 4.5 9.75 9.75M19.5 9V4.5M19.5 4.5H15M19.5 4.5 14.25 9.75M4.5 15v4.5M4.5 19.5H9M4.5 19.5l5.25-5.25M19.5 15v4.5M19.5 19.5H15M19.5 19.5l-5.25-5.25'
            )}
        </button>
    {/if}
</div>

<style>
    .zoom-row {
        position: absolute;
        bottom: 0;
        left: 0;
        display: flex;
        gap: 8px;
        padding: 4px 8px;
        border: 2px solid var(--color-gray-700);
        border-radius: 8px;
        color: var(--color-gray-300);
        background: rgb(0 0 0 / 0.7);
        touch-action: manipulation;
        user-select: none;
    }

    .zoom-row.full {
        margin: 8px;
    }

    .zoom-row.aside {
        visibility: hidden;
    }

    .off {
        color: var(--color-gray-700);
    }
</style>
