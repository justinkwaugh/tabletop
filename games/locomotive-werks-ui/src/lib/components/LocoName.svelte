<script lang="ts">
    import { locomotiveData, type LocomotiveId } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { kindColor, kindOf, locomotiveName } from '$lib/utils/locomotives.js'
    import KindShape from './KindShape.svelte'

    // A locomotive as History writes it: its generation on a square in the kind's colour (with the
    // kind's shape for colour-blind players), then its name, bold unless the line is quiet.
    let { locomotiveId, quiet = false }: { locomotiveId: LocomotiveId; quiet?: boolean } = $props()

    const gameSession = getGameSession()
</script>

<span class="loco-name" class:quiet
    ><span class="square" style:--kind={kindColor(locomotiveId, gameSession.kindPalette)}
        >{locomotiveData(locomotiveId).generation}{#if gameSession.colorBlind}<svg
                class="shape"
                viewBox="-6 -6 12 12"
                aria-hidden="true"><KindShape kind={kindOf(locomotiveId)} size={10} /></svg
            >{/if}</span
    >{locomotiveName(locomotiveId)}</span
>

<style>
    .loco-name {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 4px;
        font-weight: 700;
        white-space: nowrap;
    }

    .loco-name.quiet {
        font-weight: 400;
    }

    .square {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        gap: 2px;
        min-width: 17px;
        height: 17px;
        padding: 0 3px;
        box-sizing: border-box;
        border-radius: 3px;
        background: var(--kind);
        box-shadow: 0 1px 1px rgba(16, 28, 40, 0.35);
        color: #16140f;
        font-family: 'LW Abril', Georgia, serif;
        font-size: 13.5px;
        font-style: normal;
        font-weight: 400;
        line-height: 1;
    }

    .shape {
        width: 9px;
        height: 9px;
    }
</style>
