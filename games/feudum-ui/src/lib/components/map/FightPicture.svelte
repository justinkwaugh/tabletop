<script lang="ts">
    import ActionCardFace from '$lib/components/pieces/ActionCardFace.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import MonsterToken from '$lib/components/pieces/MonsterToken.svelte'
    import PawnPiece from '$lib/components/pieces/PawnPiece.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import WeaponPicture from '$lib/components/pieces/WeaponPicture.svelte'
    import type { FightArt } from '$lib/model/fightTally.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'

    /** R-4.8.2 */
    let {
        art,
        size,
        x,
        y,
        paintOf
    }: {
        art: FightArt
        size: number
        x: number
        y: number
        paintOf: (playerId: string) => SeatPaint
    } = $props()
</script>

{#if art.kind === 'pawn'}
    <PawnPiece paint={paintOf(art.playerId)} character={art.character} {size} {x} {y} />
{:else if art.kind === 'monster'}
    <MonsterToken monster={art.monster} paint={paintOf(art.playerId)} {size} {x} {y} />
{:else if art.kind === 'marker'}
    <SeatToken kind="marker" paint={paintOf(art.playerId)} {size} {x} {y} />
{:else if art.kind === 'feudum'}
    <LocationDisc kind="feudum" guild={art.guild} {size} {x} {y} />
{:else if art.kind === 'saltpeter'}
    <GoodToken good="saltpeter" {size} {x} {y} />
{:else if art.kind === 'weapon'}
    <WeaponPicture weapon={art.weapon} {size} {x} {y} />
    {#each art.turnedIn as good, index (index)}
        <GoodToken {good} size={size * 0.6} x={x + size * 0.55} y={y + size * 0.45} />
    {/each}
{:else}
    <ActionCardFace
        faceShown
        kind="defend"
        paint={paintOf(art.playerId)}
        width={size * 0.66}
        x={x + size * 0.17}
        {y}
    />
{/if}
