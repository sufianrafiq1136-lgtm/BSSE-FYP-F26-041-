# Flutter Android setup

The Phase 1 app is the default entry point in `BSSE-FYP-F26-041-/lib/main.dart`. It uses Firebase Authentication and Cloud Firestore directly; it does not require the ASP.NET API or a PC-hosted service. Firestore Security Rules enforce farm and role access. The web app continues to use the ASP.NET API.

From `BSSE-FYP-F26-041-/`:

```powershell
flutter pub get
flutter run
```

For local emulator data, start the Firebase Auth and Firestore emulators:

```powershell
cd ..\firebase
npx firebase emulators:start --project demo-smartpoultry --only auth,firestore
```

Then run the app from the Flutter folder:

```powershell
flutter run --dart-define=FIREBASE_EMULATOR=true --dart-define=FIREBASE_PROJECT_ID=demo-smartpoultry
```

The emulator build connects to Auth at `10.0.2.2:9099` and Firestore at `10.0.2.2:8080`. No `API_BASE_URL` is needed. Emulator users and data stay local; use the documented seed script only with `demo-smartpoultry`.

The production Firebase project configured in `lib/firebase_options.dart` is `first-app-131`. Before using the direct-Firestore app with live data, deploy the reviewed Firestore rules from the `firebase/` folder:

```powershell
npx firebase deploy --only firestore:rules --project first-app-131
```

The app supports owner signup, profile/password management, farms, sheds, batches, team members, manager assignments, and Super Admin account status management. Team members start with `farm1234` and are prompted to change it. Firestore provides local read caching; writes require connectivity. Physical-device acceptance should be performed after the production rules are deployed.
