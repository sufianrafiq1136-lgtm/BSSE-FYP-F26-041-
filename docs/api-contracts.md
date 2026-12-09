# API contracts

Base path: `/api/v1`. JSON uses camelCase and string enum values. Protected routes require `Authorization: Bearer <SmartPoultry access token>`. Public authentication endpoints return a signed token and profile. Validation errors use `{ "error": "validation_error", "message": "..." }`; missing resources return 404; out-of-scope access returns 403; conflicts return 409.

| Method and path | Role/scope | Purpose |
|---|---|---|
| `POST /auth/register` | Anonymous | Create an account with `{ fullName, email, phoneNumber?, password, confirmPassword }`. The first Development account is SuperAdmin; later signup accounts are FarmOwner. |
| `POST /auth/login` | Anonymous | Validate SQL password hash and return an access token and user profile. |
| `GET /auth/me` | Signed in | Current profile and role. |
| `GET /users` | Super Admin | List SQL-backed profiles. |
| `GET /users/{uid}` | Super Admin | Get one profile. |
| `POST /users` | Super Admin | Create a FarmOwner/FarmManager/FarmStaff account. Initial password is `farm1234`. |
| `PUT /users/{uid}/status` | Super Admin | Activate/deactivate an account. |
| `GET /profile` | Signed in | Current profile. |
| `PUT /profile` | Signed in | Update own name, phone, and preferred language. |
| `POST /profile/password` | Signed in | Change password with `{ currentPassword, newPassword }`; clears the initial-password flag. |
| `GET /farms?page=1&pageSize=20&search=` | Signed in | Authorized, paged farm list. |
| `POST /farms` | Farm Owner or Super Admin | Owners create farms under their own UID. Super Admin supplies an active owner UID. |
| `GET /farms/{id}` | Authorized farm | Farm details. |
| `PUT /farms/{id}` | SuperAdmin/owning Owner | Update name, location, description. |
| `POST /farms/{id}/archive` | SuperAdmin/owning Owner | Soft archive; conflicts if active batches exist. |
| `GET /farms/{id}/managers` | Authorized farm | Active team members. |
| `POST /farms/{id}/managers` | SuperAdmin/owning Owner | Assign an existing Farm Manager by UID. |
| `DELETE /farms/{id}/managers/{managerUid}` | SuperAdmin/owning Owner | Deactivate assignment. |
| `POST /farms/{id}/team` | SuperAdmin/owning Owner | Create a FarmManager/FarmStaff SQL account and assignment. Team members start with `farm1234`. |
| `GET /sheds?farmId=` | Signed in | Authorized sheds. |
| `POST /sheds` | SuperAdmin/Owner | Create a shed. |
| `GET /sheds/{id}` | Authorized farm | Shed details. |
| `PUT /sheds/{id}` | SuperAdmin/Owner | Change shed name/capacity. |
| `POST /sheds/{id}/archive` | SuperAdmin/Owner | Soft archive; conflicts while an active batch exists. |
| `GET /batches?farmId=&shedId=` | Signed in | Authorized batch list. |
| `POST /batches` | Signed in with farm scope | Create a batch; SQL Server enforces one active batch per shed. |
| `GET /batches/{id}` | Authorized farm | Batch details and age. |
| `PUT /batches/{id}` | Authorized farm | Edit active batch. |
| `POST /batches/{id}/complete` | Authorized farm | Complete active batch. |
| `GET /dashboard/summary` | Signed in | Statistics for authorized data. |

Farm results use `{ items, pageNumber, pageSize, totalCount }`. Shed/batch lists return arrays. `/health` is anonymous and returns process status.
