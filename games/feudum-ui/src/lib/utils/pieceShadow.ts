/** In px. */
export const SoftDrop = 1

/**
 * As a blur of 2 px, 0.8 dark, in shapes one over the other, each `reach` px past the piece's
 * outline.
 */
export const ShadowSteps: readonly { readonly reach: number; readonly opacity: number }[] = [
    { reach: 0, opacity: 0.17 },
    { reach: 0.8, opacity: 0.15 },
    { reach: 1.6, opacity: 0.105 },
    { reach: 2.4, opacity: 0.066 },
    { reach: 3.2, opacity: 0.04 },
    { reach: 4.2, opacity: 0.026 }
]
