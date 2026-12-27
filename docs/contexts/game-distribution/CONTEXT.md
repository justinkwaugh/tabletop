# Game Distribution

Game Distribution owns Game Title discovery and the site’s selection of versioned Logic and UI Artifacts. Hosted Games follow the current Publication for their Game Title rather than pinning artifact versions.

## Catalog

**Game Title**:
The stable catalog identity of a supported game. Hosted Game Instances reference a Game Title independently of its currently published artifacts.
_Avoid_: Game package, Game type, Title release

**Catalog Entry**:
A lightweight, non-executable discovery description of a Game Title, including its presentation metadata, availability, and serializable configuration option definitions (`configOptions`) attached by the backend from the served Logic Artifact's definition. It can be consumed without loading title-specific executable code.
_Avoid_: Game definition, UI definition

**Series**:
A named group of related Game Titles that the library shelves together behind one tile with its own page. A Game Title declares its Series in its Catalog Entry; the Site Frontend owns the Series' name and description, and leaves a title on the main shelf if it does not know the Series or the viewer can discover only one of its titles. It is a library grouping, separate from the 18xx Game Family context, which owns shared 18xx code and vocabulary.
_Avoid_: Category, Collection

**Title Tag**:
A label a Game Title declares in its Catalog Entry for the kind of game it is, such as `abstract`, `cube-rail`, `winsome` or `18xx`; a title may carry several. Tags describe the game and know nothing of where it is shown: Discord lobby channels each name the Tags whose games they list. A title released before Tags existed reads as `general`. A Tag may share a value with a Series, as `18xx` does, but stays a separate field.
_Avoid_: Genre, Category

**Beta**:
An expectation-setting maturity label for a Game Title. It is not an access-control or resource-authorization boundary.
_Avoid_: Restricted, prerelease entitlement

**Public Beta**:
A Beta Game Title that every viewer can discover, not only Active Accounts holding the Beta Catalog Visibility Grant.
_Avoid_: Open beta

**Beta Catalog Visibility Grant**:
The grant that exposes Beta Game Titles other than Public Beta titles to an Active Account in catalog discovery. It does not authorize access to a Game or confer administrative authority.
_Avoid_: Beta entitlement, Beta access role

## Artifacts and Publication

**Logic Artifact**:
An immutable, versioned server deployment of a Game Title’s Game Runtime.
_Avoid_: Rules release, backend game

**UI Artifact**:
An immutable, versioned client module containing a Game Title’s UI and an embedded Game Runtime.
_Avoid_: Frontend release, presentation artifact

**Shared Library Artifact**:
An immutable, content-addressed bundle of shared dependencies (such as TypeBox or `@tabletop/common`) published under `games/_runtimes/<name>/<hash>/` alongside Logic and UI Artifacts. A Logic Artifact or UI Artifact declares any Shared Library Artifacts it imports in a `runtimes.json` manifest so the backend and browser can share one evaluated copy across titles targeting the same hash; older hashes remain in place while any active or rollback-reachable Publication still references them.
_Avoid_: Shared runtime, Game Runtime

**Site Frontend Artifact**:
The independently deployed client host that discovers and loads UI Artifacts and provides shared platform presentation and capabilities. It does not own Game Title-specific presentation.
_Avoid_: Game UI, UI Artifact

**Game UI Artifact Isolation**:
Containment of a UI Artifact's title-specific implementation so one Game Title cannot interfere with another or with the Site Frontend Artifact. It does not restrict the UI Artifact from using capabilities intentionally supplied by the Site Frontend Artifact.
_Avoid_: Capability isolation, Game sandbox

**Publication**:
The site’s current selection of one Logic Artifact and one compatible UI Artifact for a Game Title. A Hosted Game uses its Game Title’s current Publication.
_Avoid_: Game Title Release, deployment
