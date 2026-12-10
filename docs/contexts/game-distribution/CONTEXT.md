# Game Distribution

Game Distribution owns Game Title discovery and the site’s selection of versioned Logic and UI Artifacts. Hosted Games follow the current Publication for their Game Title rather than pinning artifact versions.

## Catalog

**Game Title**:
The stable catalog identity of a supported game. Hosted Game Instances reference a Game Title independently of its currently published artifacts.
_Avoid_: Game package, Game type, Title release

**Catalog Entry**:
A lightweight, non-executable discovery description of a Game Title, including its presentation metadata and availability. It can be consumed without loading title-specific executable code.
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

**Site Manifest**:
The single record of every Game Title’s current Publication and the current Site Frontend Artifact. It exists only where the site serves from; the repository holds no copy of it.
_Avoid_: Repo manifest, version file

**Game Catalogue**:
The repository’s list of Game Titles and the package that implements each. It identifies titles without selecting versions.
_Avoid_: Manifest, catalog (the discovery Catalog is a different thing)

**Logic-changing Publication**:
A Publication change that selects both a new Logic Artifact and a new UI Artifact embedding that logic. Logic cannot be published without a matching UI Artifact.
_Avoid_: Logic-only Publication

**UI-only Publication**:
A Publication change that selects a new UI Artifact while retaining the current Logic Artifact. The new UI Artifact embeds the unchanged logic.

**Unavailable Publication**:
A Publication whose selected artifacts cannot currently be served. Its failure does not make unrelated Game Titles unavailable.

**Publication Validation**:
Proof that the artifacts required by a proposed Publication—including any Shared Library Artifacts declared in `runtimes.json`—exist, load, identify the expected Game Title and versions, and form a valid selection. A failed validation leaves the previous Publication current.

## Configuration

**Configuration Definition**:
The Game Title-owned meanings, value domains, defaults, dependencies, and compatibility rules for Game Configuration. It is loaded with the selected title capability rather than being part of catalog discovery.
_Avoid_: Catalog configuration, form schema

## Compatibility

**Operational Compatibility**:
The requirement that the current Logic Artifact can load a surviving Hosted Game’s latest canonical State and continue play. It does not promise forward History Navigation, replay, or Fork compatibility with earlier logic.
_Avoid_: Deterministic replay compatibility

**Loaded Client Compatibility**:
The guarantee that an already-loaded client containing an older minor or patch Logic version can continue against a newer server in the same major line. A major mismatch requires the client to reload.

**Game UI Host Bridge Contract**:
The version-tolerant bidirectional client interface between the Site Frontend Artifact and an independently versioned UI Artifact. It carries host capabilities into the UI Artifact and Game Session presentation state and commands back to host-owned UI.
_Avoid_: Shared frontend API, internal bridge

**Logic Rollback**:
Selection of an earlier Logic Artifact after a newer one was published. Once newer logic has processed canonical State, rollback requires explicit reverse State compatibility; otherwise recovery proceeds through a forward-fix Publication.
