/**
 * docs/hidden-information.md: every rule here is decided from who looks, never from what data is
 * present; a Local game holds every field. R-3.1, R-5.1
 */
export function handFaceShown(viewerId: string | undefined, ownerId: string): boolean {
    return viewerId === ownerId
}

/** R-4.4.4, R-6.2 */
export function writFaceShown(
    viewerId: string | undefined,
    ownerId: string,
    revealedAtGameEnd = false
): boolean {
    return revealedAtGameEnd || viewerId === ownerId
}

/** R-5-H1 The same crowned disc to all, its holder included, until flipped. */
export function sealFaceShown(flippedToBead: boolean): boolean {
    return flippedToBead
}

/** Host View is its own explicit look at the faces. */
export interface Looker {
    readonly viewerId: string | undefined
    readonly hostView?: boolean
}

/** R-3.1 Asked before the field is read: a Local game holds it and still shows the back. */
export function seesHand({ viewerId, hostView }: Looker, actorId: string): boolean {
    return hostView === true || handFaceShown(viewerId, actorId)
}

/** R-4.4.1, R-4.4.3 */
export function seesWrits({ viewerId, hostView }: Looker, actorId: string): boolean {
    return hostView === true || writFaceShown(viewerId, actorId)
}
