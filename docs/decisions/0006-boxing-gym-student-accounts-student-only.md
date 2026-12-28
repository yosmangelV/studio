# 0006: Boxing Gym, being a student is a linked row, not a permission

- **Status:** accepted
- **Recorded:** 2026-12-28
- **Supersedes:** point 3 of [0005](0005-boxing-gym-student-accounts.md), only where it allows a student row to be linked to a user with `instructor` or `admin`. The rest of 0005 stands.

## Context

[0005](0005-boxing-gym-student-accounts.md) kept mixed accounts: `system_access` on a student accepts any list of permissions, so a student row can be linked to a user with `instructor` or `admin`. That was harmless while the linked user had a random password nobody received. With invitations and password recovery, every way a student is given access, deactivated, deleted or relinked also becomes a way a staff account can be handed over or kept alive:

- Recovery could reach an existing confirmed staff account whose email matches a student.
- A deactivation racing with an invitation could leave a linked account with staff permissions, and the staff guards only read the JWT, not the student row.
- Deleting a student row removes the link, not the access.

Each review of [`student-accounts.md`](../../apps/boxing-gym-api/specs/student-accounts.md) found another combination. They all come from the same rule.

## Decision

**Being a student is having a linked, active `students` row. It is not a permission, and the API never writes permissions to a student account.**

1. `system_access` on `POST /students` and `PATCH /students/{id}` only means "give access" and accepts exactly `["student"]`; any other list is a 422. Giving access invites and links; it writes nothing to `app_metadata`.
2. The student dependency ignores the `student` permission. It resolves the student from `sub` and checks the row on every request (linked, active), and rejects any token carrying `instructor` or `admin`: a staff account never resolves to a student.
3. Giving access never reuses a Supabase user that has `instructor` or `admin`: the API answers 409 before sending any email.
4. Staff accounts (instructor, admin) are managed outside the student endpoints. Until a staff spec exists, they are created by hand, as the existing ones were.

## Alternatives

**Keep mixed accounts and close each case.** Every fix added a condition to invitation, deactivation and deletion, and the next review found a new interleaving. A failure in any of them hands out staff access.

**Keep a `student` permission in `app_metadata`.** Writing it is a second step after linking, in another system with no transaction, so a late write can outlive a deactivation and a reactivation. The row check already decides access, so the permission adds nothing but that race.

**Split the permissions per route instead of per account.** It still needs the student row to be checked on every staff route, which the staff guards do not do today.

## Consequences

- **Worst case of a failed or racing operation is student access**, which `get_current_student` checks against the student row (linked, active) on every request. Linking is the last write of an invitation and is atomic, so there is no late write to race with.
- **The frontend cannot tell a student from a token alone.** A session without staff permissions goes to the student area, which calls `GET /me`; a 403 shows that the account has no access.
- **An instructor who wants to train as a student needs a second account** with a different email. Accepted: it is rare and keeps the two areas apart.
- **Existing mixed accounts must be found before deploying**: the read-only pre-deploy check in `student-accounts.md` lists linked students whose user has `instructor` or `admin`, and the owner resolves them by hand.
- [`specs/user-management.md`](../../apps/boxing-gym-api/specs/user-management.md), already superseded, no longer describes how staff accounts are created.
