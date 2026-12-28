# 0006: Boxing Gym, student accounts carry only the student permission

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

**A student account carries `student` and nothing else.**

1. `system_access.permissions` on `POST /students` and `PATCH /students/{id}` accepts exactly `["student"]`; any other list is a 422.
2. Giving access never reuses a Supabase user that has `instructor` or `admin`: the API answers 409 before sending any email.
3. Staff accounts (instructor, admin) are managed outside the student endpoints. Until a staff spec exists, they are created by hand, as the existing ones were.
4. The student dependency still rejects tokens carrying `admin` (0005, point 3) as defence in depth.

## Alternatives

**Keep mixed accounts and close each case.** Every fix added a condition to invitation, deactivation and deletion, and the next review found a new interleaving. A failure in any of them hands out staff access.

**Split the permissions per route instead of per account.** It still needs the student row to be checked on every staff route, which the staff guards do not do today.

## Consequences

- **Worst case of a failed or racing operation is student access**, which `get_current_student` checks against the student row (linked, active) on every request.
- **An instructor who wants to train as a student needs a second account** with a different email. Accepted: it is rare and keeps the two areas apart.
- **Existing mixed accounts must be found before deploying**: the read-only pre-deploy check in `student-accounts.md` lists linked students whose user has `instructor` or `admin`, and the owner resolves them by hand.
- [`specs/user-management.md`](../../apps/boxing-gym-api/specs/user-management.md), already superseded, no longer describes how staff accounts are created.
