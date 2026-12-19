<script lang="ts">
    import { WAITRESS_FACE_ART } from '$lib/utils/art.js'
    import NearerMark from '../NearerMark.svelte'

    // What decides a sale beside the price: the steps a chain is counted nearer, its waitresses
    // and its drive-ins. The host lays the badges out and sets --mark-height and --mark-font.
    let {
        nearer,
        waitresses,
        driveIn = false
    }: { nearer: number; waitresses?: string; driveIn?: boolean } = $props()
</script>

{#if nearer > 0}
    <span
        class="mark nearer fc-caps"
        title="Milestones: at dinnertime, houses count this chain {nearer} {nearer === 1
            ? 'step'
            : 'steps'} nearer than it is"><NearerMark />−{nearer}</span
    >
{/if}
{#if waitresses}
    <span
        class="mark waitresses fc-caps"
        title="Waitresses at work: the chain with the most wins a sale tied on price and distance"
    >
        <img class="face" src={WAITRESS_FACE_ART} alt="" draggable="false" />
        {waitresses}
    </span>
{/if}
{#if driveIn}
    <span
        class="mark drive-in fc-caps"
        title="Drive-in: every corner of its restaurants is an entrance this turn">Drive-in</span
    >
{/if}

<style>
    .mark {
        display: flex;
        align-items: center;
        box-sizing: border-box;
        height: var(--mark-height, 20px);
        border: 1.5px solid var(--fc-ink);
        border-radius: 5px;
        font-size: var(--mark-font, 13px);
        white-space: nowrap;
    }
    .nearer {
        gap: 2px;
        padding: 0 4px 0 3px;
        background: #fdf6e3;
    }
    .waitresses {
        gap: 3px;
        padding: 0 5px 0 1px;
        background: #b9a3d0;
    }
    .drive-in {
        padding: 0 5px;
        background: #fdf6e3;
    }
    .face {
        width: calc(var(--mark-height, 20px) - 5px);
        height: calc(var(--mark-height, 20px) - 5px);
        border-radius: 3px;
    }
</style>
