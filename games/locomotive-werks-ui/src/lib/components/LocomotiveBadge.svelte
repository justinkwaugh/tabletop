<script lang="ts">
    import { locomotiveData, type LocomotiveId } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { kindColor, kindOf, locomotiveName } from '$lib/utils/locomotives.js'
    import KindShape from './KindShape.svelte'

    // `full` names the locomotive with its generation ("Passenger I"), in larger type.
    let { locomotiveId, full = false }: { locomotiveId: LocomotiveId; full?: boolean } = $props()

    const gameSession = getGameSession()

    const generation = $derived(locomotiveData(locomotiveId).generation)
</script>

<span
    class="badge"
    class:full
    style:--kind={kindColor(locomotiveId, gameSession.kindPalette)}
    title={locomotiveName(locomotiveId)}
    ><span class="generation"
        >{generation}{#if gameSession.colorBlind}<svg
                class="shape"
                viewBox="-6 -6 12 12"
                aria-hidden="true"><KindShape kind={kindOf(locomotiveId)} size={10} /></svg
            >{/if}</span
    ><span class="name"
        >{full ? locomotiveName(locomotiveId) : locomotiveData(locomotiveId).kind}</span
    ></span
>

<style>
    .badge {
        display: inline-flex;
        align-items: stretch;
        overflow: hidden;
        border: 1.5px solid #232d36;
        border-radius: 5px;
        background: #edf1f4;
        color: #232d36;
        font-size: 12px;
        font-weight: 700;
        line-height: 1.35;
        white-space: nowrap;
        vertical-align: middle;
    }

    .full {
        font-size: 14px;
        line-height: 1.5;
    }

    .generation {
        padding: 0 5px;
        background: var(--kind);
        font-family: 'LW Abril', Georgia, serif;
        font-weight: 400;
    }

    .shape {
        display: inline-block;
        width: 0.7em;
        height: 0.7em;
        margin-left: 3px;
        vertical-align: -0.02em;
    }

    .name {
        padding: 0 5px;
        font-family: 'LW Baskerville', Georgia, serif;
    }

    .full .generation {
        padding: 0 6px;
    }

    .full .name {
        padding: 0 7px;
    }

    @container lw-action (width < 56rem) {
        .full {
            font-size: 12.5px;
        }

        .full .generation,
        .full .name {
            padding: 0 5px;
        }
    }
</style>
