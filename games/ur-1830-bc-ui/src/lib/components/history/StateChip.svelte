<script lang="ts">
    import { KINGDOMS, type KingdomId } from '@tabletop/ur-1830-bc'
    import { stateShape } from '$lib/utils/stateShape.js'
    import { StateColor, StateInk } from '$lib/utils/palette.js'

    // A state as the player seals show it: its colour, its shape and its name.
    let { kingdomId }: { kingdomId: KingdomId } = $props()

    const shape = $derived(stateShape(kingdomId))
</script>

<span class="state" style:background={StateColor[kingdomId]} style:color={StateInk[kingdomId]}>
    <svg viewBox={shape.viewBox} class="shape" aria-hidden="true">
        <path d={shape.outline} fill="currentColor"></path>
    </svg>
    <span>{KINGDOMS[kingdomId].name}</span>
</span>

<style>
    /* An inline block whose baseline is its text's, so it lines up with the words round it. */
    .state {
        display: inline-block;
        padding: 0 6px 0 4px;
        border-radius: 4px;
        box-shadow: 0 0 0 1px rgba(28, 18, 12, 0.55);
        font-size: 12px;
        font-weight: 700;
        line-height: 18px;
        white-space: nowrap;
    }
    .shape {
        display: inline-block;
        width: 13px;
        height: 13px;
        vertical-align: -2px;
    }
</style>
