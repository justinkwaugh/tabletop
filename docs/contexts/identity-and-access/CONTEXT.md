# Identity and Access

Identity and Access owns User Account lifecycle, authentication methods, sessions, and administrative role assignment. Resource-specific authorization and preference semantics belong to their consuming contexts.

## Accounts

**User Account**:
The persistent identity through which a person accesses the platform. “User” is acceptable shorthand when it is unambiguous.
_Avoid_: Person, Profile, User record

**Account ID**:
The permanent identity of a User Account. It is never reused, including after deletion.

**Public User Profile**:
The Account ID and Username published for an Active Account. Private Account details and non-Active Accounts are not discoverable.

**Username**:
The case-insensitively unique login name and public handle of a User Account. It is nonempty after trimming, preserves chosen display casing, and excludes control characters. A person choosing a Username cannot choose an Offensive Username. No newly chosen Username, including an Administrative Rename, may contain "@", because password sign-in also accepts an Email Address; an existing Username containing "@" keeps working, since a sign-in is matched as a Username before it is tried as an Email Address.
_Avoid_: Display name, login ID

**Offensive Username**:
A Username containing a slur or offensive language, by the word list in `libs/backend-services/src/moderation/offensiveLanguage.ts`. The check runs only when a person sets or changes the letters of their Username, so an existing Account is not locked out by a later change to the list, and an Administrator's rename is not subject to it: renaming is how a false match gets resolved.

**Administrative Rename**:
An Administrator's change to another Account's Username. Because the old name may be why it is being changed, it also rewrites the Player name in every Game the Account has a seat in, and because the Username is the login name, it emails the Account the new one.

**Account Completion**:
The requirements for normal platform use: a Username, a Verified Email Address, and an Age Confirmation. A Password Credential is optional when another Authentication Method exists. Accounts already Active when Age Confirmation was introduced are not asked for it.

**Age Confirmation**:
The person's own statement, given once when finishing an account, that they meet the site's minimum age of 13. The same tick accepts the Terms of Service. It records only when it was given, never a date of birth.

**Email Address**:
The private email associated with a User Account. Comparison and uniqueness are case-insensitive.

**Verified Email Address**:
An Email Address whose control has been established through an Email Verification Challenge or a trusted provider assertion.

**Pending Email Address**:
A proposed replacement awaiting verification while the existing Verified Email Address remains active and the Account retains its status. Verification atomically promotes an available address and releases the previous one; an unverified proposal reserves neither an address nor an Authentication Method.

## Account Status

**Account Status**:
The mutually exclusive lifecycle status of a User Account: Incomplete, Active, Inactive, or Deleted.

**Incomplete**:
A User Account that has not satisfied Account Completion. It may authenticate only for onboarding, verification, Set Password, and logout.

**Active**:
A complete User Account permitted normal platform use. Only Active Accounts publish a Public User Profile.

**Inactive**:
A retained User Account disabled by an Administrator through a Ban. It cannot establish or continue an Authenticated Session and may prove identity only for support.

**Deleted**:
The terminal, anonymized tombstone of a removed User Account. It cannot authenticate or become another status.

**Account Deletion**:
Turning a User Account into its Deleted tombstone: by its owner with Recent Authentication, or by an Administrator for another non-Administrator Account. Administrator Accounts cannot be deleted. It releases the Username, Email Address and External Identities for reuse, and every seat the Account held shows "Deleted player N", numbered within each Game. No Username may contain the word "deleted".
_Avoid_: Soft-deleted, archived

**Abandoned Sign-up**:
An Incomplete Account never Active, 3 days after it was created. A daily sweep removes its record outright, with no tombstone, and releases its Username, Email Address, External Identities, sessions, challenges, preferences and subscriptions. An Account seated in any Game is kept. No email is sent, since the address was never verified.
_Avoid_: Stale account, expired sign-up

**Ban**:
The Administrator operation making an Incomplete or Active Account Inactive, advancing its Session Generation in the same commit so that lifting the Ban revives no earlier session. It keeps the Account's Username, Email Address and External Identities reserved, closes its Realtime Connections, stops its Attention Notices, and releases it from Games: see Banned Player in the Game Lifecycle context. An Administrator cannot Ban their own Account or another Administrator. Lifting a Ban restores Active or Incomplete, by Account Completion.
_Avoid_: Suspension, deactivation

## Authentication

**Authentication Method**:
A means by which a User Account proves identity: a Password Credential or External Identity. An Account must retain at least one Authentication Method.

**Password Credential**:
A secret used to authenticate a User Account. Leading and trailing whitespace is ignored, interior whitespace and case are significant, and the minimum length is twelve characters after trimming. A password sign-in names its Account by Username or Email Address; one naming no Account, or an Account without a Password Credential, is refused only after the same password check, so the refusal does not reveal which Usernames or Email Addresses exist. Password attempts are budgeted per Account, however the sign-in names it.
_Avoid_: Password record

**External Identity**:
A stable, provider-qualified identity linked to exactly one User Account. An Account may link at most one identity from each provider. Linking requires Recent Authentication and completes only a Provider Authorization Attempt the linking session began.
_Avoid_: Social account, provider email

**Trusted External Provider**:
A provider whose verified-email assertion is accepted as proof of email control for Account linking. Google and Discord are currently trusted; additional providers require an explicit trust decision.

**Set Password**:
The operation that establishes a new Password Credential, replacing any existing one, authorized by Recent Authentication or a Set Password Challenge. It advances the Account's Session Generation in the same commit, which terminates every earlier Authenticated Session of the Account.
_Avoid_: Password Recovery

**Authentication Challenge**:
A purpose-bound, single-use proof with a fifteen-minute lifetime, consumed in the same commit as the operation it authorizes. Issuing a replacement invalidates earlier challenges for the same Account and purpose. A challenge never establishes an Authenticated Session.
_Avoid_: Authentication token, verification token

**Email Verification Challenge**:
An Authentication Challenge proving control of its exact target Email Address.

**Email Change Challenge**:
An Authentication Challenge proving control of a Pending Email Address, bound to the Account, its current Verified Email Address and Session Generation. Consuming it promotes the verified replacement and ends earlier Authenticated Sessions without making the Account Incomplete.

**Set Password Challenge**:
An Authentication Challenge, bound to the Email Address it was sent to, authorizing Set Password for an Incomplete or Active Account without establishing an Authenticated Session. It changes neither Account Status nor email verification; the person signs in afterwards through an Authentication Method.

**Authenticated Session**:
Ongoing authorization associated with a User Account, recorded server-side under an unguessable Session ID that the session cookie carries. It has a 180-day absolute lifetime and no sliding extension from ordinary activity, and it ends early through Logout, Logout All, Set Password, a verified Email Address change, or a Ban. A cookie without a live record authorizes nothing. An Account may have multiple concurrent sessions.
_Avoid_: Login cookie, stateless session

**Session ID**:
The unguessable identifier of one Authenticated Session. It is the only authorization the session cookie carries and is never derived from Account data. It is a bearer secret: logs and error reports carry its Secret Reference instead, and the cache service keeps its cache key, which embeds the Session ID, out of its diagnostics.

**Secret Reference**:
A one-way digest of a bearer value with enough entropy to defeat enumeration: a Session ID, an Authorization State or a data token. It is stable for the same value and useless for presenting it, and application logs and error reports name such a value only through it. The secrets and codes of Authentication Challenges, passwords, provider credentials and any other supplied secret are redacted outright, never digested, because a digest of a short code is an offline verifier for it.
_Avoid_: Masked token, session hash

**Session Generation**:
A counter on the User Account that every Authenticated Session records when it is established. A session authorizes only while its recorded generation equals the Account's. A Password Credential or Verified Email Address change, or a Ban, advances the generation in the same commit, so no earlier session survives it, including one established concurrently.

**Recent Authentication**:
Successful proof through an Authentication Method within the previous fifteen minutes for one Authenticated Session, required to change an Email Address or Password Credential or link an External Identity. Ordinary activity and renewing a session after a Password Credential change do not refresh that proof.

**Reauthentication**:
Proof through an Authentication Method of the Account that already holds the current Authenticated Session, which refreshes that session's Recent Authentication. It establishes no session, extends no lifetime, and cannot switch the session to another Account: a Password Credential must be the Account's own and an External Identity must already be linked to it.
_Avoid_: Re-login, step-up

**Provider Authorization Attempt**:
One pass through an external provider's authorization flow, begun on this platform for a stated purpose: sign-in, linking, or Reauthentication. Its Authorization State is an unpredictable value with a ten-minute lifetime, bound to the provider, the purpose and the registered return address, and held by whoever began the attempt: the Authenticated Session for linking and Reauthentication, the browser's session cookie for sign-in. Each holder keeps at most one attempt, so beginning another replaces it. A provider callback is accepted only with the state of the live attempt its own holder keeps. An attempt held by an Authenticated Session is consumed exactly once; an attempt held by a sign-in cookie is cleared from that browser when its callback completes, and the provider's single-use authorization code is what limits a copy of the cookie taken earlier.
_Avoid_: OAuth state parameter, CSRF token

**Logout**:
Termination of the current Authenticated Session. Any Account holding a session may log out; a copied cookie for that session stops authorizing at the same moment.

**Logout All**:
Termination of every Authenticated Session belonging to a User Account, including the one requesting it.

## Authorization

**Role Assignment**:
An additive authorization grant associated with a User Account. A role is effective only while the Account is Active.

**Admin Role**:
The role making an Active Account eligible to exercise administrative authority. It does not replace ordinary Active Account access.

**Administrator**:
An Active User Account assigned the Admin Role.

**Admin Mode**:
An explicit, recently authenticated session mode in which an Administrator may exercise administrative bypasses. Outside Admin Mode, the Administrator behaves as an ordinary Active Account.

**Beta Catalog Visibility Grant**:
An additive grant that makes Beta Game Titles other than Public Beta titles visible to an Active Account in catalog discovery. It does not authorize access to a Game or confer administrative authority.
_Avoid_: Beta entitlement, Beta access role

**Alpha Catalog Visibility Grant**:
An additive grant that makes Alpha Game Titles visible to an Active Account in catalog discovery. Like the Beta grant, it authorizes neither Game access nor administrative authority.
_Avoid_: Alpha entitlement, Alpha access role

**Developer Role**:
An additive grant exposing developer tooling, such as debug views and the host view of a Game, to an Active Account. It includes the Alpha and Beta Catalog Visibility Grants, so Alpha and Beta Game Titles are visible in catalog discovery. It confers no administrative authority.

**Assignable Role**:
A Role Assignment an Administrator may grant or revoke for another User Account: the Alpha Catalog Visibility Grant, the Beta Catalog Visibility Grant, and the Developer Role. The Admin Role is not assignable through this path.
