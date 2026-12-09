# Farm access

| Operation | Super Admin (app owner) | Farm Owner | Farm Manager | Farm Staff |
|---|---|---|---|---|
| Open a farm and view its sheds and batches | Any farm | Own farms | Assigned farms | Assigned farms |
| Add a farm | Choose an active owner | From My profile or Farms | No | No |
| Edit or archive a farm | Any farm | Own farms | No | No |
| Add, edit, or archive a shed | Any farm | Own farms | No | No |
| Create, edit, or complete a batch | Any farm | Own farms | Assigned farms | No |
| Add or remove farm team members | Yes via API | Own farms | No | No |
| Disable an account | Other accounts | No | No | No |
| Edit own profile and language | Yes | Yes | Yes | Yes |

Public signup creates a Farm Owner profile. Each farm has its own location and owner UID, and each shed belongs to one farm. A team assignment grants access to its specific farm. The Super Admin account is provisioned separately.
Archived farm records remain available to the Super Admin and owner for review. An active batch must be completed before its shed or farm can be archived. The API checks the verified identity, role and farm access before serving or changing records. Batch completion uses the server's UTC date.
