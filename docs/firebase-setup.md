# Firebase setup and emulator workflow

## Local emulator mode

1. Install Node.js 20+ and npm, then run `cd firebase; npm install`.
2. Start the suite: `npx firebase emulators:start --project demo-smartpoultry --only auth,firestore`.
3. In another terminal run `npm run seed` from `firebase/`. This creates emulator-only admin/owner/manager accounts, one demo farm, one manager assignment, and one EC shed. Each seed login uses the password printed by the script (`FarmDemo!2026`). It must never be used against a production Firebase project.
4. The Flutter Android app talks directly to the emulators; run it with `--dart-define=FIREBASE_EMULATOR=true --dart-define=FIREBASE_PROJECT_ID=demo-smartpoultry`. The ASP.NET API is only required when testing the web app/API integration.

Firebase Admin SDK accepts Auth Emulator tokens only when `FIREBASE_AUTH_EMULATOR_HOST` is set. Firestore's .NET builder uses emulator detection when `FIRESTORE_EMULATOR_HOST` is set. Keep the same project ID in mobile/web clients, API, and CLI. Prefer a `demo-` project ID so accidental non-emulated calls cannot reach live Firebase services.

## Confirmed Firebase project

The owner confirmed `first-app-131` as the SmartPoultry Firebase project on 2026-10-30. Existing Flutter options already reference this project. The API and web development configuration now target it as well. The Web API key and app ID are client configuration values; no Admin service-account key is stored in the repository.

The Firebase CLI remains pointed at the isolated `demo-smartpoultry` emulator project by default. Keep emulator commands and seed scripts on that demo project; do not run the seed script against `first-app-131`.

## Production/server setup

- Email/Password sign-in is enabled and the selected project is `first-app-131`.
- The existing `lib/firebase_options.dart` configuration already references the selected project. If Firebase app registrations or package IDs are changed later, regenerate it using `flutterfire configure`.
- The web development settings now use the existing Firebase web app configuration. Override with environment variables for any deployment.
- Configure `FIREBASE_PROJECT_ID` to the same ID. Provide Google Application Default Credentials through the deployment identity or workload identity. Do not commit service account JSON, paste credentials into appsettings, or expose Admin credentials to clients.
- Unset `FIREBASE_AUTH_EMULATOR_HOST` and `FIRESTORE_EMULATOR_HOST` in production. `UseAuthEmulator` must be false.
- Flutter now uses direct Firestore SDK access. Publish the tested role-based rules to the target project before using a production mobile build. The API's Admin SDK bypasses Firestore rules and remains the MVC web data path.
- To deploy the current rules after reviewing the target project: `npx firebase deploy --only firestore:rules --project first-app-131` from `firebase/`.
- Configure authorized web domains and a Firebase password reset email template. Public owner signup chooses a password. Farm-team accounts start with the shared initial password `farm1234` and receive a first-login password-change prompt. No invitation email is sent.

## Rules tests

Run `cd firebase; npm run test:rules`. The demo emulator suite covers owner/member scopes, owner onboarding, team invitation claim, role boundaries, Super Admin provisioning, unauthenticated denial, and active-batch guard writes. Passing emulator tests do not deploy or verify rules in `first-app-131`.

The existing `BSSE-FYP-F26-041-/lib/firebase_options.dart` and Android `google-services.json` point to `first-app-131`. The owner confirmed this project for SmartPoultry. Firebase credentials for the ASP.NET Core server are still required before the API can access live Firestore data.
