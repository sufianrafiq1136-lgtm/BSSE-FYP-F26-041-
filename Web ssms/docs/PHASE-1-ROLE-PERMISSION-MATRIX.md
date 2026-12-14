# Phase 1 role and permission matrix

The API authorizes each farm, shed, flock, daily entry, team action, activity request and issue report from the signed-in user ID, role, active farm membership and active shed grant. Hiding a menu item does not grant or revoke server access.

| Capability | SuperAdmin | FarmOwner | FarmManager | FarmStaff |
|---|---|---|---|---|
| Farm list and details | All farms | Farms they own | Farms with active membership | Member farms; shed data still requires an explicit grant |
| Create or edit farms | Yes | Owned farms | No | No |
| Archive or restore farms | Yes | Owned farms | No | No |
| Create, edit, archive or restore sheds | Any authorized farm | Owned farms | No | No |
| Read shed and flock history | All | Owned farms | Granted sheds | Granted sheds |
| Create, edit or complete flock | All | Owned farms | Granted sheds | No |
| Record daily operations | Yes | Owned sheds | Granted sheds | Granted sheds |
| Record manual environment readings | Yes | Owned sheds | Granted sheds | No |
| Manage farm team memberships | All farms | Owned farms | No | No |
| Grant or revoke shed access | All farms | Owned farms | No | No |
| View roster contacts | Yes | Own farm/team members | Name and role only | No roster |
| Create users and change roles | Yes, protected admin operation | No global account changes | No | No |
| Activate or deactivate account | Yes | Remove local farm membership only | No | No |
| View platform audit events | Yes | No | No | No |
| View scoped activity and issue reports | All | Own farm scope | Assigned farm/shed scope | Granted shed scope |
| Edit own profile, change password, log out | Yes | Yes | Yes | Yes |

Account activation and farm membership are separate. Owners may remove access from their farms without disabling an account that has a legitimate appointment with another owner. Role reassignment checks farm ownership, active memberships and the protected administrator role.

**Roman Urdu.** Admin tamam platform manage karta hai. Owner sirf apne farms aur team manage karta hai. Manager aur staff ko farm membership ke saath har shed ki alag active ijazat chahiye. Staff daily entry aur issue report kar sakta hai, lekin flock, farm ya user role edit nahin kar sakta. Owner local membership hata sakta hai. Global account disable administrator karta hai.
