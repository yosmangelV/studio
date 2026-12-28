# Decisions

Short records of the architecture decisions behind this monorepo: the context, what was decided, the alternatives and the consequences. A decision is never edited to say something else; when it changes, a new record replaces it and the old one is marked as superseded.

| # | Decision | Status |
|---|---|---|
| [0001](0001-boxing-gym-one-deployment-per-school.md) | Boxing Gym: one deployment per school | accepted |
| [0002](0002-announcement-api-nestjs.md) | Announcement API: NestJS and MongoDB | accepted |
| [0003](0003-boxing-gym-api-fastapi.md) | Boxing Gym API: Python and FastAPI | accepted |
| [0004](0004-boxing-gym-mobile-capacitor.md) | Boxing Gym mobile: Capacitor over the existing Angular app | accepted |
| [0005](0005-boxing-gym-student-accounts.md) | Boxing Gym: student accounts by admin invitation | accepted; point 3 partly superseded by 0006 |
| [0006](0006-boxing-gym-student-accounts-student-only.md) | Boxing Gym: being a student is a linked row, not a permission | accepted |
| [0007](0007-boxing-gym-production-and-development-environments.md) | Boxing Gym: separate production and development environments | proposed |

Longer write-ups live in [`../case-studies/`](../case-studies), starting with [turning Boxing Gym into a template](../case-studies/boxing-gym-template.md).
