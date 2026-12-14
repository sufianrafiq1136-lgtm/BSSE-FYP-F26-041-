## Approved Figma frontend

- The Farm Owner Overview is a screen-specific exception. Its approved visual reference is the workspace file `V3/Owner/Overview.pdf`.

- V4 is the final approved revision. Implement its 44 frames in [Smart Farms](https://www.figma.com/design/yocAM5rj3xCmfkWVFpo5X1/) exclusively. V3 and earlier interfaces are superseded. Forgot-password and reset-password remain functional outside the V4 layouts.

- Use the approved frames in the supplied Smart Farms Figma file as the sole frontend specification. Identify the approved revision and check for usable exported source before editing. Prefer matching exported code and assets.
- Replace conflicting legacy UI throughout the frontend. Every visible page, section, action and component must have an approved design reference. Never mix revisions or invent a missing screen, control or layout.
- Match each role’s sidebar, header, page structure, typography, colors, spacing, icons, buttons, cards, tables and charts. Follow the specified flows, modal states, dropdowns and interactions.
- Adapt the frontend to existing APIs while preserving backend behavior, database models, authentication and authorization. Backend capabilities alone do not authorize new visible features.
- Implement complete screens together. Reuse components only where they match the approved frames. Support responsive layouts without horizontal overflow and use targeted visual and functional checks.
- If the approved design is inaccessible or a required screen or state is missing, stop and identify the missing reference. These rules take precedence over general workflow discretion for frontend decisions.

## Development Efficiency and Token Optimization

- Prioritize fast, accurate implementation with minimal token consumption.
- Read only files directly related to the current task.
- Do not repeatedly scan the entire project.
- Reuse previously discovered project context.
- Avoid unnecessary terminal commands and repeated file reads.
- Target 3–5 commands for simple changes where practical.
- Batch related changes into a single implementation pass.
- Avoid lengthy explanations and unnecessary planning for simple tasks.
- Do not generate temporary scripts unless required.
- Do not reinstall existing dependencies.
- Do not restart running development servers unnecessarily.
- Avoid full project builds after minor UI changes.
- Limit terminal output to relevant information.
- If repeated attempts fail, report the blocker instead of continuing indefinitely.

## Development Workflow

- Understand the requested feature before implementation.
- Implement complete features instead of making tiny incremental changes.
- Follow the existing project architecture and technology stack.
- Reuse existing components, functions and utilities.
- Do not modify unrelated files.
- Do not remove existing working functionality.
- Avoid unnecessary dependencies and overengineering.
- Do not create duplicate components or pages.
- Make reasonable minor implementation decisions independently.
- Ask for clarification only when an important requirement is missing.

## Backend and Database

- Connect frontend screens with actual backend APIs.
- Use proper database relationships and validation.
- Avoid hardcoded data in completed production features.
- Clearly identify temporary mock data.
- Implement loading, empty, success and error states.
- Maintain consistent data across all dashboards.
- Implement secure authentication and authorization.

## Smart Farms Role Management

- Maintain separate permissions for App Admin, Farm Owner, Farm Manager and Farm Labour.
- Enforce role-based access control on both frontend and backend.
- Prevent unauthorized access to other farms and their data.
- Ensure team management and role assignment work correctly.
- Maintain accurate sales, purchases, inventory and party account records.

## Testing and Quality Assurance

- Perform targeted validation after small changes.
- Run comprehensive tests after completing major modules.
- Check responsive layouts and prevent horizontal overflow.
- Verify important buttons, forms and navigation.
- Perform appropriate security checks for authentication, permissions and financial operations.
- Do not repeatedly run successful tests without a reason.
- Never claim untested functionality has been verified.

## Response Format

Keep final responses concise and include only:

1. Implemented features.
2. Modified files.
3. Validation results.
4. Remaining issues or blockers.

Do not provide lengthy explanations unless requested.
