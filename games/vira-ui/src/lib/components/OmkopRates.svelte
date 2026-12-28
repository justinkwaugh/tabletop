<script lang="ts">
    import type { ContractDefinition } from '@tabletop/vira'
    import { signed } from '$lib/utils/contractText.js'
    import { secondName } from '$lib/utils/rulesText.js'

    // Beside the choice to exchange or turn again: what the pool pays and costs if the declarer
    // plays now, and after it.
    let { definition }: { definition: ContractDefinition } = $props()

    const rows = $derived(
        definition.secondExchangePool === undefined
            ? []
            : [
                  { label: 'Play now', rates: definition.pool },
                  { label: `After ${secondName(definition)}`, rates: definition.secondExchangePool }
              ]
    )
</script>

<table aria-label="Betar from or to the pool">
    <thead>
        <tr>
            <th>Pool, in betar</th>
            <th scope="col">Won</th>
            <th scope="col">Lost</th>
            <th scope="col">Codille</th>
        </tr>
    </thead>
    <tbody>
        {#each rows as { label, rates } (label)}
            <tr>
                <th scope="row">{label}</th>
                <td>{signed(rates.won)}</td>
                <td>{signed(-rates.lost)}</td>
                <td>{signed(-rates.codille)}</td>
            </tr>
        {/each}
    </tbody>
</table>

<style>
    table {
        width: max-content;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
    }

    th,
    td {
        padding: 1px 10px;
        font-weight: 400;
        text-align: center;
    }

    th:first-child {
        padding-left: 0;
        text-align: left;
    }

    th {
        color: #e8c35a;
    }

    thead th {
        border-bottom: 1px solid rgb(232 195 90 / 0.45);
    }
</style>
