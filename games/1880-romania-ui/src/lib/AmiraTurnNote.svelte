<script lang="ts">
    /**
     * Tells the player acting for one of Amira's companies what they decide and who decides the
     * rest (§XI.3).
     */
    let {
        companyName,
        track,
        station,
        step
    }: { companyName: string; track: string; station: string; step: string } = $props()
    const doing = $derived(
        step === 'PlacingStation'
            ? `place ${companyName}’s stations, free`
            : step === 'RunningTrains'
              ? `run ${companyName}’s leased train on its best run`
              : `build ${companyName}’s track: one tile, free of terrain costs`
    )
</script>

<p class="amira-note">
    <strong>For Amira:</strong> you {doing}.
    <span class="others">Track: {track}. Stations: {station}.</span>
</p>

<style>
    .amira-note {
        margin: 4px 12px 6px;
        color: var(--rail-text, #514536);
        font-size: 13px;
        text-align: center;
    }
    .others {
        opacity: 0.75;
    }
</style>
