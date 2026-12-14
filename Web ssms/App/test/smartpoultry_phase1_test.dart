import 'dart:convert';

import '../lib/smartpoultry/phase1_app.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

class FakeAuth implements SmartAuth {
  FakeAuth({this.initiallySignedIn = true, this.userId = 'test-user'});
  final bool initiallySignedIn;
  final String userId;
  @override
  Stream<bool> get changes => Stream<bool>.value(initiallySignedIn);
  @override
  bool get signedIn => initiallySignedIn;
  @override
  String? get uid => userId;
  @override
  Future<String> idToken() async => 'test-token';
  @override
  Future<void> changePassword(
    String currentPassword,
    String newPassword,
  ) async {}
  @override
  Future<String> createOwnerToken(
    String email,
    String password,
    String fullName,
  ) async => 'test-owner-token';
  @override
  Future<String> createTeamMemberToken(String email, String fullName) async =>
      'test-member-token';
  @override
  Future<void> completeTeamMemberProvisioning() async {}
  @override
  Future<void> resetPassword(String email) async {}
  @override
  Future<void> signIn(String email, String password) async {}
  @override
  Future<void> signOut() async {}
}

class FakePlatformData implements PlatformData {
  FakePlatformData({this.staleData = false, this.profileLanguage = 'en'});
  @override
  bool staleData;
  final String profileLanguage;
  @override
  void beginRefresh() {}
  @override
  Future<void> clearCache() async {}
  @override
  Future<void> completeBatch(String id) async {}
  @override
  Future<Map<String, dynamic>> registerOwner(
    Map<String, dynamic> input,
    String idToken,
  ) async => input;
  @override
  Future<Map<String, dynamic>> createFarm(Map<String, dynamic> input) async =>
      input;
  @override
  Future<Map<String, dynamic>> updateFarm(
    String id,
    Map<String, dynamic> input,
  ) async => {'id': id, ...input};
  @override
  Future<void> archiveFarm(String id) async {}
  @override
  Future<List<Map<String, dynamic>>> farmManagers(String farmId) async => [];
  @override
  Future<String> createTeamInvite(
    String farmId,
    Map<String, dynamic> input,
  ) async => 'invite-id';
  @override
  Future<void> assignManager(String farmId, String managerUid) async {}
  @override
  Future<void> removeManager(String farmId, String managerUid) async {}
  @override
  Future<Map<String, dynamic>> createTeamMember(
    String farmId,
    Map<String, dynamic> input,
  ) async => input;
  @override
  Future<Map<String, dynamic>> createShed(Map<String, dynamic> input) async =>
      input;
  @override
  Future<Map<String, dynamic>> updateShed(
    String id,
    Map<String, dynamic> input,
  ) async => {'id': id, ...input};
  @override
  Future<void> archiveShed(String id) async {}
  @override
  Future<Map<String, dynamic>> createBatch(Map<String, dynamic> input) async =>
      {...input, 'id': 'new-batch'};
  @override
  Future<Map<String, dynamic>> updateBatch(
    String id,
    Map<String, dynamic> input,
  ) async => {...input, 'id': id};
  @override
  Future<void> updateLanguage(
    String language,
    Map<String, dynamic>? profile,
  ) async {}
  @override
  Future<Map<String, dynamic>> updateProfile(
    Map<String, dynamic> input,
  ) async => input;
  @override
  Future<List<Map<String, dynamic>>> users() async => [];
  @override
  Future<Map<String, dynamic>> createUser(Map<String, dynamic> input) async =>
      input;
  @override
  Future<void> setUserStatus(String uid, bool isActive) async {}
  @override
  Future<void> markPasswordChanged() async {}
  @override
  Future<Map<String, dynamic>> me() async => {
    'uid': 'test-user',
    'fullName': 'Test Owner',
    'email': 'owner@example.test',
    'role': 'FarmOwner',
    'preferredLanguage': profileLanguage,
    'isActive': true,
  };
  @override
  Future<Map<String, dynamic>> dashboard() async => {
    'farmCount': 0,
    'shedCount': 0,
    'activeShedCount': 0,
    'activeBatchCount': 0,
    'initiallyPlacedBirdCount': 0,
    'recentBatches': [],
  };
  @override
  Future<List<Map<String, dynamic>>> farms() async => [];
  @override
  Future<List<Map<String, dynamic>>> sheds({String? farmId}) async => [];
  @override
  Future<List<Map<String, dynamic>>> batches({
    String? farmId,
    String? shedId,
  }) async => [];
}

class _RecordedShedData extends FakePlatformData {
  @override
  Future<List<Map<String, dynamic>>> farms() async => [
    {'id': 'farm1', 'name': 'Hill farm', 'isActive': true},
  ];

  @override
  Future<List<Map<String, dynamic>>> sheds({String? farmId}) async => [
    {
      'id': 'shed1', 'farmId': 'farm1', 'name': 'East shed', 'status': 'Active',
      'environment': {
        'recordedAt': '2026-12-04T10:00:00Z',
        'temperatureC': 25.5, 'humidityPercent': 62, 'ammoniaPpm': 0,
      },
    },
  ];
}

void main() {
  testWidgets('expanding a shed shows its recorded values and units', (tester) async {
    await tester.pumpWidget(SmartPoultryApp(auth: FakeAuth(), data: _RecordedShedData()));
    await tester.pumpAndSettle();
    final shed = find.text('East shed · Hill farm');
    await tester.drag(find.byType(ListView).first, const Offset(0, -1000));
    await tester.pumpAndSettle();
    await tester.tap(shed);
    await tester.pumpAndSettle();
    expect(find.text('25.5 °C'), findsOneWidget);
    expect(find.text('62 %'), findsOneWidget);
    expect(find.text('0 ppm'), findsOneWidget);
    expect(find.text('—'), findsNWidgets(3));
  });
  test(
    'owner registration sends its temporary Firebase token to the API',
    () async {
      final client = MockClient((request) async {
        expect(request.url.path, '/api/v1/onboarding/owner');
        expect(request.headers['authorization'], 'Bearer registration-token');
        expect(jsonDecode(request.body), {'fullName': 'New Owner'});
        return http.Response(
          '{"uid":"new-owner","role":"FarmOwner"}',
          201,
          headers: {'content-type': 'application/json'},
        );
      });
      final api = SmartPoultryApi(
        FakeAuth(userId: 'owner-registration-test'),
        client: client,
        baseUrl: 'https://api.example.test/api/v1',
      );

      final result = await api.registerOwner({
        'fullName': 'New Owner',
      }, 'registration-token');

      expect(result['role'], 'FarmOwner');
      await api.clearCache();
      client.close();
    },
  );

  test('API 4xx responses are not hidden by cached profile data', () async {
    var statusCode = 200;
    final client = MockClient((_) async {
      if (statusCode == 200) {
        return http.Response(
          '{"uid":"test-user","fullName":"Test Owner"}',
          200,
          headers: {'content-type': 'application/json'},
        );
      }
      return http.Response(
        '{"message":"Not found"}',
        statusCode,
        headers: {'content-type': 'application/json'},
      );
    });
    final api = SmartPoultryApi(FakeAuth(), client: client);

    await api.me();
    statusCode = 404;
    await expectLater(
      api.me(),
      throwsA(
        isA<ApiFailure>().having(
          (error) => error.statusCode,
          'statusCode',
          404,
        ),
      ),
    );
    expect(api.staleData, isFalse);
    client.close();
  });

  test('API connection errors identify the configured host', () async {
    final client = MockClient((request) async {
      throw http.ClientException('Connection refused', request.url);
    });
    final api = SmartPoultryApi(
      FakeAuth(
        userId: 'connection-test-${DateTime.now().microsecondsSinceEpoch}',
      ),
      client: client,
      baseUrl: 'http://10.0.2.2:5080/api/v1',
    );

    await expectLater(
      api.me(),
      throwsA(
        isA<ApiFailure>().having(
          (error) => error.message,
          'message',
          contains('10.0.2.2:5080'),
        ),
      ),
    );
    expect(api.staleData, isTrue);
    client.close();
  });

  testWidgets(
    'signed-in home shows farm and environmental empty states',
    (tester) async {
      await tester.pumpWidget(
        SmartPoultryApp(auth: FakeAuth(), data: FakePlatformData()),
      );
      await tester.pumpAndSettle();
      expect(find.text('Farm overview'), findsOneWidget);
      expect(
        find.text('No farms assigned yet.'),
        findsNothing,
      ); // Other tabs own their empty states.
      await tester.tap(find.text('My farms').last);
      await tester.pumpAndSettle();
      expect(find.text('No farms assigned yet.'), findsOneWidget);
      await tester.tap(find.text('Dashboard'));
      await tester.pumpAndSettle();
      expect(
        find.text('Shed environment'),
        findsOneWidget,
      );
      expect(find.text('No active sheds to monitor.'), findsOneWidget);
    },
  );

  testWidgets(
    'owner can open Add farm from Profile without choosing an owner',
    (tester) async {
      await tester.pumpWidget(
        SmartPoultryApp(auth: FakeAuth(), data: FakePlatformData()),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Profile').last);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Add farm'));
      await tester.pumpAndSettle();
      expect(find.text('Farm name'), findsOneWidget);
      expect(find.text('Location'), findsOneWidget);
      expect(find.text('Farm owner'), findsNothing);
    },
  );

  testWidgets(
    'cached data is labeled offline and Urdu direction is right-to-left',
    (tester) async {
      await tester.pumpWidget(
        SmartPoultryApp(
          auth: FakeAuth(),
          data: FakePlatformData(staleData: true, profileLanguage: 'ur'),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.text('آف لائن · محفوظ معلومات دکھائی جا رہی ہیں'),
        findsOneWidget,
      );
      final direction = tester.widget<Directionality>(
        find.byType(Directionality).last,
      );
      expect(direction.textDirection, TextDirection.rtl);
    },
  );

  testWidgets('login screen validates fields before calling sign-in', (
    tester,
  ) async {
    await tester.pumpWidget(
      SmartPoultryApp(
        auth: FakeAuth(initiallySignedIn: false),
        data: FakePlatformData(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign in').last);
    await tester.pump();
    expect(find.text('Enter a valid email.'), findsOneWidget);
  });
}
