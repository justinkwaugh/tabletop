<script lang="ts">
    import { onDestroy, onMount, type Snippet } from 'svelte'
    import type { EnlargedFace, Pressed } from '$lib/model/tableLayers.svelte.js'
    import { getTableLayers } from './tableLayersContext.js'

    /** `face` reads current props, so a back enlarges as a back. */
    let {
        face,
        label,
        detail,
        tag = 'g',
        off = false,
        among,
        key,
        place = lies,
        children
    }: {
        face: () => EnlargedFace
        label: string
        detail?: string
        tag?: 'g' | 'div'
        off?: boolean
        among?: object
        key?: string
        place?: () => Element | undefined
        children: Snippet
    } = $props()

    const layers = getTableLayers()
    const owner = {}
    let name = $derived(detail ? `${label}, ${detail}` : label)

    let drawn: Element | undefined = $state.raw(undefined)
    function lies() {
        return drawn?.closest('[data-read-place]') ?? drawn?.firstElementChild ?? undefined
    }

    function enlarge(event: Event & { currentTarget: Pressed }) {
        event.stopPropagation()
        layers?.enlarge(owner, face, { key, place, among, pressed: event.currentTarget })
    }

    onMount(() => {
        if (key !== undefined) {
            return
        }
        return layers?.lay(owner, {
            get set() {
                return among
            },
            pieces: () => (off ? [] : [{ key: '', face, place }]),
            stands: () => drawn
        })
    })

    function onKey(event: KeyboardEvent & { currentTarget: Pressed }) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            enlarge(event)
        }
    }

    onDestroy(() => {
        layers?.ownerGone(owner)
    })
</script>

{#if !layers || off}
    {@render children()}
{:else if tag === 'g'}
    <g
        role="button"
        tabindex="0"
        aria-label="Enlarge {name}"
        pointer-events="all"
        cursor="zoom-in"
        data-enlarge={label}
        onclick={enlarge}
        onkeydown={onKey}
        bind:this={drawn}
    >
        {@render children()}
    </g>
{:else}
    <div
        role="button"
        tabindex="0"
        aria-label="Enlarge {name}"
        class="cursor-zoom-in"
        data-enlarge={label}
        onclick={enlarge}
        onkeydown={onKey}
        bind:this={drawn}
    >
        {@render children()}
    </div>
{/if}
