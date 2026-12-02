<script lang="ts">
    import type { TrainKind } from '@tabletop/1862'
    import { PermitNames, permitImage, permitLabel } from './permits.js'
    let {
        kinds,
        size,
        overlapping = false
    }: { kinds: readonly TrainKind[]; size: number; overlapping?: boolean } = $props()
</script>

<span
    class="permits"
    class:overlapping
    role="group"
    aria-label={`Permits: ${kinds.map((kind) => PermitNames[kind]).join(', ')}`}
>
    {#each kinds as kind (kind)}
        <img
            src={permitImage(kind)}
            width={size}
            height={size}
            alt={PermitNames[kind]}
            title={permitLabel(kind)}
        />
    {/each}
</span>

<style>
    .permits {
        display: inline-flex;
        gap: 3px;
        vertical-align: middle;
    }
    .overlapping {
        gap: 0;
    }
    .overlapping img + img {
        margin-left: -3px;
    }
</style>
