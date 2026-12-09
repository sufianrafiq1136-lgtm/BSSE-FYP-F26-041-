import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'firebase_options.dart';
import 'smartpoultry/phase1_app.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final useEmulator = const bool.fromEnvironment('FIREBASE_EMULATOR');
  if (useEmulator) {
    const project = String.fromEnvironment(
      'FIREBASE_PROJECT_ID',
      defaultValue: 'demo-smartpoultry',
    );
    await Firebase.initializeApp(
      options: FirebaseOptions(
        apiKey: 'demo-key',
        appId: '1:1234567890:android:smartpoultrydemo',
        messagingSenderId: '1234567890',
        projectId: project,
      ),
    );
    await FirebaseAuth.instance.useAuthEmulator('10.0.2.2', 9099);
    FirebaseFirestore.instance.useFirestoreEmulator('10.0.2.2', 8080);
  } else {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
  }
  final auth = FirebaseSmartAuth(FirebaseAuth.instance);
  runApp(SmartPoultryApp(auth: auth, data: FirebasePlatformData(auth)));
}
