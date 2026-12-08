import { expect, test } from '@playwright/test'

for (const scenario of [
    'runPrivateHandPlayAndUndo',
    'runPatchedSubmissionCorrection',
    'runPrivateHandDelivery',
    'runSpectatorChatReadPosition',
    'runPrivateHandDrawAndReload',
    'runPrivateHandExploration',
    'runExplorationUndoPastSystemAction',
    'runPrivateHandHostView',
    'runPrivateHandProtectedFallback',
    'runCorrectionDuringAnimation',
    'runRejectionDuringAnimation',
    'runLocalSelectionLifetime',
    'runLocalSelectionKeptByTitle',
    'runLocalSelectionOwnAction',
    'runRedoInSimultaneousPlay',
    'runRedoKeptBesideExploration',
    'runRedoDropsDraftAndHidesInHostView',
    'runRejectedRedo'
] as const) {
    test(scenario, async ({ page }) => {
        await page.goto('/session-test.html')
        const result = await page.evaluate(async (name) => {
            const url = new URL(
                '/src/lib/model/tests/privateHandSession.fixture.ts',
                window.location.href
            ).href
            const fixture = await import(url)
            return fixture[name]()
        }, scenario)
        expect(Object.values(result).every((value) => value === true)).toBe(true)
    })
}

for (const mode of [
    'simultaneous',
    'fallback',
    'rejection',
    'host',
    'acting-player',
    'perspective-change',
    'notification',
    'legacy',
    'animation'
] as const) {
    test(`optimistic Undo: ${mode}`, async ({ page }) => {
        await page.goto('/session-test.html')
        const result = await page.evaluate(async (mode) => {
            const fixture = await import(
                new URL('/src/lib/model/tests/privateHandSession.fixture.ts', window.location.href)
                    .href
            )
            return fixture.runOptimisticUndoScenario(mode)
        }, mode)
        expect(result).toEqual({ optimistic: true, reconciled: true })
    })
}

for (const mode of [
    'delayed',
    'failed',
    'disposed',
    'undo',
    'resync-failure',
    'perspective-change'
] as const) {
    test(`deferred history: ${mode}`, async ({ page }) => {
        await page.goto('/session-test.html')
        const result = await page.evaluate(async (mode) => {
            const fixture = await import(
                new URL('/src/lib/model/tests/privateHandSession.fixture.ts', window.location.href)
                    .href
            )
            return fixture.runDeferredHistory(mode)
        }, mode)
        expect(Object.values(result).every((value) => value === true)).toBe(true)
    })
}
