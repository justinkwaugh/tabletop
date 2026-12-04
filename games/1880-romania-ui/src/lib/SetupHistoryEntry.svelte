<script lang="ts">
    import { CompanyToken } from '@tabletop/18xx-ui'
    import type { SessionRomania } from './session.svelte.js'
    let { session }: { session: SessionRomania } = $props()

    const BoardNames: Readonly<Record<string, string>> = {
        transylvania: 'Transylvania',
        kingdom: 'Regatul României',
        amira: 'Regatul României with Amira'
    }
    const variant = $derived(session.gameState.variant)
    const first = $derived(session.gameState.amira?.companyIds[0])
</script>

<!-- The variant's board, and Amira's first company drawn as the game began (§XI). -->
<div class="setup-entry">
    {#if variant}<span>Played on the {BoardNames[variant]} board</span>{/if}
    {#if first}<span class="amira"
            ><CompanyToken appearance={session.mapView.stations[first]} size={18} />Amira drew {session.companyName(
                first
            )}, par Ł70 in its third slot</span
        >{/if}
</div>

<style>
    .setup-entry {
        display: flex;
        flex-direction: column;
        gap: 0.25em;
        color: var(--rail-text, #463e35);
        line-height: 1.333em;
    }
    .setup-entry > span:first-child {
        font-weight: 600;
    }
    .amira {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
</style>
