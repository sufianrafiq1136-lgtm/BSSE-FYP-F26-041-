import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

abstract interface class SmartAuth {
  Stream<bool> get changes;
  bool get signedIn;
  String? get uid;
  Future<void> signIn(String email, String password);
  Future<String> createOwnerToken(
    String email,
    String password,
    String fullName,
  );
  Future<String> createTeamMemberToken(String email, String fullName);
  Future<void> completeTeamMemberProvisioning();
  Future<void> changePassword(String currentPassword, String newPassword);
  Future<void> resetPassword(String email);
  Future<void> signOut();
  Future<String> idToken();
}

class FirebaseSmartAuth implements SmartAuth {
  FirebaseSmartAuth(this.auth);
  final FirebaseAuth auth;
  bool _teamEmulatorConfigured = false;
  bool _teamFirestoreEmulatorConfigured = false;
  @override
  Stream<bool> get changes =>
      auth.authStateChanges().map((user) => user != null);
  @override
  bool get signedIn => auth.currentUser != null;
  @override
  String? get uid => auth.currentUser?.uid;
  @override
  Future<void> signIn(String email, String password) async {
    await auth.signInWithEmailAndPassword(
      email: email.trim(),
      password: password,
    );
  }

  @override
  Future<String> createOwnerToken(
    String email,
    String password,
    String fullName,
  ) async {
    final ownerAuth = await _provisioningAuth();
    UserCredential credential;
    try {
      credential = await ownerAuth.createUserWithEmailAndPassword(
        email: email.trim(),
        password: password,
      );
    } on FirebaseAuthException catch (error) {
      if (error.code != 'email-already-in-use') rethrow;
      credential = await ownerAuth.signInWithEmailAndPassword(
        email: email.trim(),
        password: password,
      );
    }
    await credential.user?.updateDisplayName(fullName.trim());
    final token = await credential.user?.getIdToken(true);
    if (token == null || token.isEmpty) {
      throw StateError('Could not verify the farm owner account.');
    }
    return token;
  }

  @override
  Future<String> createTeamMemberToken(String email, String fullName) async {
    final teamAuth = await _provisioningAuth();
    UserCredential credential;
    try {
      credential = await teamAuth.createUserWithEmailAndPassword(
        email: email.trim(),
        password: 'farm1234',
      );
    } on FirebaseAuthException catch (error) {
      if (error.code != 'email-already-in-use') rethrow;
      credential = await teamAuth.signInWithEmailAndPassword(
        email: email.trim(),
        password: 'farm1234',
      );
    }
    await credential.user?.updateDisplayName(fullName.trim());
    final token = await credential.user?.getIdToken(true);
    if (token == null || token.isEmpty) {
      throw StateError('Could not verify the new team account.');
    }
    return token;
  }

  @override
  Future<void> completeTeamMemberProvisioning() async =>
      (await _provisioningAuth()).signOut();

  Future<FirebaseAuth> provisioningAuth() => _provisioningAuth();

  Future<FirebaseAuth> _provisioningAuth() async {
    const appName = 'smartpoultry-team-provisioning';
    FirebaseApp teamApp;
    try {
      teamApp = Firebase.app(appName);
    } on FirebaseException {
      teamApp = await Firebase.initializeApp(
        name: appName,
        options: auth.app.options,
      );
    }
    final teamAuth = FirebaseAuth.instanceFor(app: teamApp);
    if (const bool.fromEnvironment('FIREBASE_EMULATOR') &&
        !_teamEmulatorConfigured) {
      await teamAuth.useAuthEmulator('10.0.2.2', 9099);
      _teamEmulatorConfigured = true;
    }
    if (const bool.fromEnvironment('FIREBASE_EMULATOR') &&
        !_teamFirestoreEmulatorConfigured) {
      FirebaseFirestore.instanceFor(
        app: teamApp,
      ).useFirestoreEmulator('10.0.2.2', 8080);
      _teamFirestoreEmulatorConfigured = true;
    }
    return teamAuth;
  }

  @override
  Future<void> changePassword(
    String currentPassword,
    String newPassword,
  ) async {
    final user = auth.currentUser;
    final email = user?.email;
    if (user == null || email == null || email.isEmpty) {
      throw StateError('Sign in again before changing your password.');
    }
    final credential = EmailAuthProvider.credential(
      email: email,
      password: currentPassword,
    );
    await user.reauthenticateWithCredential(credential);
    await user.updatePassword(newPassword);
    await user.getIdToken(true);
  }

  @override
  Future<void> resetPassword(String email) =>
      auth.sendPasswordResetEmail(email: email.trim());
  @override
  Future<void> signOut() => auth.signOut();
  @override
  Future<String> idToken() async =>
      (await auth.currentUser?.getIdToken()) ?? '';
}

abstract interface class PlatformData {
  bool get staleData;
  void beginRefresh();
  Future<Map<String, dynamic>> me();
  Future<Map<String, dynamic>> dashboard();
  Future<List<Map<String, dynamic>>> farms();
  Future<List<Map<String, dynamic>>> sheds({String? farmId});
  Future<List<Map<String, dynamic>>> batches({String? farmId, String? shedId});
  Future<Map<String, dynamic>> registerOwner(
    Map<String, dynamic> input,
    String idToken,
  );
  Future<Map<String, dynamic>> createFarm(Map<String, dynamic> input);
  Future<Map<String, dynamic>> updateFarm(
    String id,
    Map<String, dynamic> input,
  );
  Future<void> archiveFarm(String id);
  Future<List<Map<String, dynamic>>> farmManagers(String farmId);
  Future<String> createTeamInvite(String farmId, Map<String, dynamic> input);
  Future<void> assignManager(String farmId, String managerUid);
  Future<void> removeManager(String farmId, String managerUid);
  Future<Map<String, dynamic>> createTeamMember(
    String farmId,
    Map<String, dynamic> input,
  );
  Future<Map<String, dynamic>> createShed(Map<String, dynamic> input);
  Future<Map<String, dynamic>> updateShed(
    String id,
    Map<String, dynamic> input,
  );
  Future<void> archiveShed(String id);
  Future<Map<String, dynamic>> createBatch(Map<String, dynamic> input);
  Future<Map<String, dynamic>> updateBatch(
    String id,
    Map<String, dynamic> input,
  );
  Future<void> completeBatch(String id);
  Future<void> updateLanguage(String language, Map<String, dynamic>? profile);
  Future<Map<String, dynamic>> updateProfile(Map<String, dynamic> input);
  Future<List<Map<String, dynamic>>> users();
  Future<Map<String, dynamic>> createUser(Map<String, dynamic> input);
  Future<void> setUserStatus(String uid, bool isActive);
  Future<void> markPasswordChanged();
  Future<void> clearCache();
}

class ApiFailure implements Exception {
  ApiFailure(this.message, {this.statusCode});
  final String message;
  final int? statusCode;
  @override
  String toString() => message;
}

class SmartPoultryApi implements PlatformData {
  SmartPoultryApi(this.auth, {http.Client? client, String? baseUrl})
    : client = client ?? http.Client(),
      baseUrl =
          baseUrl ??
          const String.fromEnvironment(
            'API_BASE_URL',
            defaultValue: 'http://10.0.2.2:5080/api/v1',
          );

  final SmartAuth auth;
  final http.Client client;
  final String baseUrl;
  final Map<String, dynamic> _memoryCache = {};
  bool lastReadWasStale = false;
  File _cacheFile(String key) => File(
    '${Directory.systemTemp.path}${Platform.pathSeparator}smartpoultry_${auth.uid ?? "guest"}_$key.json',
  );

  @override
  bool staleData = false;
  @override
  void beginRefresh() {
    staleData = false;
  }

  Future<dynamic> _request(
    String path, {
    String? method,
    Map<String, dynamic>? body,
    String? bearerToken,
  }) async {
    final token = bearerToken ?? await auth.idToken();
    if (token.isEmpty)
      throw ApiFailure(
        'Your session has expired. Sign in again.',
        statusCode: 401,
      );
    final uri = Uri.parse(
      '$baseUrl/$path'.replaceAll(RegExp(r'(?<!:)//'), '/'),
    );
    final request = http.Request(method ?? 'GET', uri)
      ..headers.addAll({
        'Authorization': 'Bearer $token',
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      })
      ..body = body == null ? '' : jsonEncode(body);
    try {
      final response = await http.Response.fromStream(
        await client.send(request).timeout(const Duration(seconds: 12)),
      );
      if (response.statusCode == 401)
        throw ApiFailure(
          'Firebase sign-in worked, but SmartPoultry could not verify your account profile. Check that the account is active and has a users profile linked to the same Firebase UID.',
          statusCode: 401,
        );
      if (response.statusCode == 403)
        throw ApiFailure(
          'You do not have permission for this action.',
          statusCode: 403,
        );
      if (response.statusCode >= 500) staleData = true;
      if (response.statusCode < 200 || response.statusCode >= 300) {
        String detail = 'The request could not be completed.';
        try {
          detail =
              (jsonDecode(response.body) as Map)['message']?.toString() ??
              detail;
        } catch (_) {}
        throw ApiFailure(detail, statusCode: response.statusCode);
      }
      return response.body.isEmpty ? null : jsonDecode(response.body);
    } on TimeoutException {
      staleData = true;
      throw ApiFailure(
        'The SmartPoultry API at ${uri.host}:${uri.port} did not respond. Check that the API is running and reachable from this device.',
      );
    } on SocketException {
      staleData = true;
      throw ApiFailure(
        'Cannot connect to the SmartPoultry API at ${uri.host}:${uri.port}. Check that the API is running and reachable from this device.',
      );
    } on http.ClientException catch (error) {
      staleData = true;
      throw ApiFailure(
        'Cannot connect to the SmartPoultry API at ${uri.host}:${uri.port}: ${error.message}',
      );
    }
  }

  Future<T> _cached<T>(
    String key,
    Future<T> Function() load,
    T Function(dynamic) decode,
  ) async {
    try {
      final result = await load();
      _memoryCache[key] = result;
      try {
        final f = _cacheFile(key);
        await f.parent.create(recursive: true);
        await f.writeAsString(jsonEncode(result));
      } catch (_) {}
      return result;
    } on ApiFailure catch (error) {
      if (error.statusCode == 401 || error.statusCode == 403) rethrow;
      if (error.statusCode != null && error.statusCode! < 500) rethrow;
      staleData = true;
      final result = _memoryCache[key] ?? await _readCache(key);
      if (result == null) rethrow;
      return decode(result);
    }
  }

  Future<dynamic> _readCache(String key) async {
    try {
      final f = _cacheFile(key);
      if (!await f.exists()) return null;
      final value = jsonDecode(await f.readAsString());
      _memoryCache[key] = value;
      return value;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<Map<String, dynamic>> me() => _cached(
    'profile',
    () async => Map<String, dynamic>.from(await _request('auth/me') as Map),
    (v) => Map<String, dynamic>.from(v as Map),
  );
  @override
  Future<Map<String, dynamic>> dashboard() => _cached(
    'dashboard',
    () async =>
        Map<String, dynamic>.from(await _request('dashboard/summary') as Map),
    (v) => Map<String, dynamic>.from(v as Map),
  );
  @override
  Future<List<Map<String, dynamic>>> farms() => _cached(
    'farms',
    () async {
      final result = await _request('farms?page=1&pageSize=100') as Map;
      return List<Map<String, dynamic>>.from(result['items'] as List);
    },
    (v) => List<Map<String, dynamic>>.from(
      (v as List).map((x) => Map<String, dynamic>.from(x as Map)),
    ),
  );
  @override
  Future<List<Map<String, dynamic>>> sheds({String? farmId}) => _cached(
    'sheds_${farmId ?? "all"}',
    () async => List<Map<String, dynamic>>.from(
      await _request(
            'sheds${farmId == null ? "" : "?farmId=${Uri.encodeQueryComponent(farmId)}"}',
          )
          as List,
    ),
    (v) => List<Map<String, dynamic>>.from(
      (v as List).map((x) => Map<String, dynamic>.from(x as Map)),
    ),
  );
  @override
  Future<List<Map<String, dynamic>>> batches({
    String? farmId,
    String? shedId,
  }) => _cached(
    'batches_${farmId ?? "all"}_${shedId ?? "all"}',
    () async {
      final q = <String, String>{
        if (farmId != null) 'farmId': farmId,
        if (shedId != null) 'shedId': shedId,
      };
      final result =
          await _request(
                'batches${q.isEmpty ? "" : "?${Uri(queryParameters: q).query}"}',
              )
              as List;
      return List<Map<String, dynamic>>.from(result);
    },
    (v) => List<Map<String, dynamic>>.from(
      (v as List).map((x) => Map<String, dynamic>.from(x as Map)),
    ),
  );
  @override
  Future<Map<String, dynamic>> registerOwner(
    Map<String, dynamic> input,
    String idToken,
  ) async => Map<String, dynamic>.from(
    await _request(
          'onboarding/owner',
          method: 'POST',
          body: input,
          bearerToken: idToken,
        )
        as Map,
  );
  @override
  Future<Map<String, dynamic>> createFarm(Map<String, dynamic> input) async =>
      Map<String, dynamic>.from(
        await _request('farms', method: 'POST', body: input) as Map,
      );
  @override
  Future<Map<String, dynamic>> updateFarm(
    String id,
    Map<String, dynamic> input,
  ) async => Map<String, dynamic>.from(
    await _request('farms/$id', method: 'PUT', body: input) as Map,
  );
  @override
  Future<void> archiveFarm(String id) async {
    await _request('farms/$id/archive', method: 'POST', body: {});
  }

  @override
  Future<List<Map<String, dynamic>>> farmManagers(String farmId) async =>
      List<Map<String, dynamic>>.from(
        (await _request('farms/$farmId/managers') as List).map(
          (item) => Map<String, dynamic>.from(item as Map),
        ),
      );
  @override
  Future<String> createTeamInvite(String farmId, Map<String, dynamic> input) =>
      Future.error(
        UnsupportedError('Team invitations use direct Firebase access.'),
      );
  @override
  Future<void> assignManager(String farmId, String managerUid) async {
    await _request(
      'farms/$farmId/managers',
      method: 'POST',
      body: {'managerUid': managerUid},
    );
  }

  @override
  Future<void> removeManager(String farmId, String managerUid) async {
    await _request('farms/$farmId/managers/$managerUid', method: 'DELETE');
  }

  @override
  Future<Map<String, dynamic>> createTeamMember(
    String farmId,
    Map<String, dynamic> input,
  ) async => Map<String, dynamic>.from(
    await _request('farms/$farmId/team', method: 'POST', body: input) as Map,
  );

  @override
  Future<Map<String, dynamic>> createShed(Map<String, dynamic> input) async =>
      Map<String, dynamic>.from(
        await _request('sheds', method: 'POST', body: input) as Map,
      );

  @override
  Future<Map<String, dynamic>> updateShed(
    String id,
    Map<String, dynamic> input,
  ) async => Map<String, dynamic>.from(
    await _request('sheds/$id', method: 'PUT', body: input) as Map,
  );

  @override
  Future<void> archiveShed(String id) async {
    await _request('sheds/$id/archive', method: 'POST', body: {});
  }

  @override
  Future<Map<String, dynamic>> createBatch(Map<String, dynamic> input) async =>
      Map<String, dynamic>.from(
        await _request('batches', method: 'POST', body: input) as Map,
      );
  @override
  Future<Map<String, dynamic>> updateBatch(
    String id,
    Map<String, dynamic> input,
  ) async => Map<String, dynamic>.from(
    await _request('batches/$id', method: 'PUT', body: input) as Map,
  );
  @override
  Future<void> completeBatch(String id) async {
    await _request('batches/$id/complete', method: 'POST', body: {});
  }

  @override
  Future<void> updateLanguage(
    String language,
    Map<String, dynamic>? profile,
  ) async {
    if (profile == null) return;
    await updateProfile({
      'fullName': profile['fullName'],
      'phoneNumber': profile['phoneNumber'],
      'preferredLanguage': language,
    });
  }

  @override
  Future<Map<String, dynamic>> updateProfile(Map<String, dynamic> input) async {
    final result = Map<String, dynamic>.from(
      await _request('profile', method: 'PUT', body: input) as Map,
    );
    _memoryCache['profile'] = result;
    return result;
  }

  @override
  Future<List<Map<String, dynamic>>> users() async =>
      List<Map<String, dynamic>>.from(
        (await _request('users') as List).map(
          (item) => Map<String, dynamic>.from(item as Map),
        ),
      );

  @override
  Future<Map<String, dynamic>> createUser(Map<String, dynamic> input) async =>
      Map<String, dynamic>.from(
        await _request('users', method: 'POST', body: input) as Map,
      );

  @override
  Future<void> setUserStatus(String uid, bool isActive) async {
    await _request(
      'users/$uid/status',
      method: 'PUT',
      body: {'isActive': isActive},
    );
  }

  @override
  Future<void> markPasswordChanged() async {
    await _request('profile/password-changed', method: 'POST', body: {});
    _memoryCache.remove('profile');
  }

  @override
  Future<void> clearCache() async {
    _memoryCache.clear();
    try {
      final prefix = 'smartpoultry_${auth.uid ?? "guest"}_';
      await for (final entity in Directory.systemTemp.list()) {
        if (entity is File && entity.uri.pathSegments.last.startsWith(prefix))
          await entity.delete();
      }
    } catch (_) {}
  }
}

/// Mobile data access uses Firebase Auth and Firestore directly. Authorization
/// is enforced by firestore.rules; this client never contains Admin SDK keys.
class FirebasePlatformData implements PlatformData {
  FirebasePlatformData(this.auth, {FirebaseFirestore? firestore})
    : firestore = firestore ?? FirebaseFirestore.instance;

  final SmartAuth auth;
  final FirebaseFirestore firestore;
  @override
  bool staleData = false;

  // Leave room for the profile, farm, shed and membership reads in security rules.
  static const _queryGroupSize = 3;

  String get _uid => auth.uid ?? (throw StateError('Sign in to continue.'));
  CollectionReference<Map<String, dynamic>> _c(String name) =>
      firestore.collection(name);
  DocumentReference<Map<String, dynamic>> _d(String collection, String id) =>
      _c(collection).doc(id);
  Map<String, dynamic> _map(DocumentSnapshot<Map<String, dynamic>> doc) =>
      _decode(doc.data() ?? <String, dynamic>{})
        ..putIfAbsent('id', () => doc.id);
  dynamic _decode(dynamic value) {
    if (value is Timestamp) return value.toDate().toUtc().toIso8601String();
    if (value is Map) {
      return value.map((key, item) => MapEntry('$key', _decode(item)));
    }
    if (value is Iterable) return value.map(_decode).toList();
    return value;
  }

  Future<Map<String, dynamic>> _profile() async {
    final snap = await _d('users', _uid).get();
    if (snap.metadata.isFromCache) staleData = true;
    if (!snap.exists || snap.data()?['isActive'] != true) {
      throw StateError(
        'Your SmartPoultry account profile is unavailable or inactive.',
      );
    }
    return _map(snap);
  }

  Future<List<Map<String, dynamic>>> _query(
    Query<Map<String, dynamic>> q,
  ) async {
    final result = await q.get();
    if (result.metadata.isFromCache) staleData = true;
    return result.docs.map(_map).toList();
  }

  @override
  void beginRefresh() => staleData = false;

  @override
  Future<Map<String, dynamic>> me() => _profile();

  @override
  Future<List<Map<String, dynamic>>> farms() async {
    final profile = await _profile();
    final role = profile['role'];
    if (role == 'SuperAdmin') return _query(_c('farms'));
    if (role == 'FarmOwner') {
      return _query(_c('farms').where('ownerId', isEqualTo: _uid));
    }
    final assignments = await _query(
      _c(
        'farmManagerAssignments',
      ).where('managerUid', isEqualTo: _uid).where('isActive', isEqualTo: true),
    );
    final result = <Map<String, dynamic>>[];
    for (final assignment in assignments) {
      final farm = await _d('farms', '${assignment['farmId']}').get();
      if (farm.metadata.isFromCache) staleData = true;
      if (farm.exists && farm.data()?['isActive'] == true)
        result.add(_map(farm));
    }
    return result;
  }

  @override
  Future<List<Map<String, dynamic>>> sheds({String? farmId}) async {
    final ids = farmId != null
        ? [farmId]
        : (await farms()).map((farm) => '${farm['id']}').toList();
    final result = <Map<String, dynamic>>[];
    for (var i = 0; i < ids.length; i += _queryGroupSize) {
      result.addAll(
        await _query(
          _c('sheds').where(
            'farmId',
            whereIn: ids.skip(i).take(_queryGroupSize).toList(),
          ),
        ),
      );
    }
    result.sort((a, b) => '${a['name']}'.compareTo('${b['name']}'));
    return result;
  }

  @override
  Future<List<Map<String, dynamic>>> batches({
    String? farmId,
    String? shedId,
  }) async {
    final visibleSheds = await sheds(farmId: farmId);
    final ids = visibleSheds
        .map((shed) => '${shed['id']}')
        .where((id) => shedId == null || id == shedId)
        .toList();
    final result = <Map<String, dynamic>>[];
    for (var i = 0; i < ids.length; i += _queryGroupSize) {
      result.addAll(
        await _query(
          _c('batches').where(
            'shedId',
            whereIn: ids.skip(i).take(_queryGroupSize).toList(),
          ),
        ),
      );
    }
    result.sort((a, b) => '${b['createdAt']}'.compareTo('${a['createdAt']}'));
    return result;
  }

  @override
  Future<Map<String, dynamic>> dashboard() async {
    final farmList = await farms();
    final shedList = await sheds();
    final batchList = await batches();
    final active = batchList
        .where((batch) => batch['status'] == 'Active')
        .toList();
    return {
      'farmCount': farmList.length,
      'shedCount': shedList.length,
      'activeShedCount': shedList
          .where((shed) => shed['status'] == 'Active')
          .length,
      'activeBatchCount': active.length,
      'totalBirdCount': active.fold<int>(
        0,
        (sum, batch) =>
            sum + ((batch['initialBirdCount'] as num?)?.toInt() ?? 0),
      ),
      'recentBatches': batchList.take(10).toList(),
    };
  }

  @override
  Future<Map<String, dynamic>> registerOwner(
    Map<String, dynamic> input,
    String idToken,
  ) async {
    final ownerAuth = auth is FirebaseSmartAuth
        ? await (auth as FirebaseSmartAuth).provisioningAuth()
        : null;
    if (ownerAuth?.currentUser == null) {
      throw StateError('Sign in with an email account first.');
    }
    final ownerDb = FirebaseFirestore.instanceFor(app: ownerAuth!.app);
    final uid = ownerAuth.currentUser!.uid;
    final user = ownerAuth.currentUser;
    final email = user?.email;
    if (email == null) throw StateError('Sign in with an email account first.');
    final userRef = ownerDb.collection('users').doc(uid);
    final batch = ownerDb.batch();
    batch.set(userRef, {
      'uid': uid,
      'fullName': '${input['fullName']}'.trim(),
      'email': email.trim(),
      'phoneNumber': '${input['phoneNumber'] ?? ''}'.trim(),
      'role': 'FarmOwner',
      'preferredLanguage': 'en',
      'isActive': true,
      'mustChangePassword': false,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    final phone = '${input['phoneNumber'] ?? ''}'.trim();
    if (phone.isNotEmpty) {
      batch.set(ownerDb.collection('uniquePhoneNumbers').doc(phone), {
        'uid': uid,
        'phoneNumber': phone,
        'createdAt': FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
    return {'uid': uid, 'role': 'FarmOwner'};
  }

  @override
  Future<Map<String, dynamic>> createFarm(Map<String, dynamic> input) async {
    final profile = await _profile();
    if (!const ['SuperAdmin', 'FarmOwner'].contains(profile['role'])) {
      throw StateError('Only farm owners and the Super Admin can add farms.');
    }
    final farm = input['farm'] as Map<String, dynamic>;
    final ref = _c('farms').doc();
    final data = {
      'id': ref.id,
      'name': '${farm['name']}'.trim(),
      'location': '${farm['location']}'.trim(),
      'ownerId': profile['role'] == 'FarmOwner' ? _uid : input['ownerId'],
      'description': '${farm['description'] ?? ''}'.trim(),
      'isActive': true,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    };
    await ref.set(data);
    return {
      ...data,
      'createdAt': DateTime.now().toUtc().toIso8601String(),
      'updatedAt': DateTime.now().toUtc().toIso8601String(),
    };
  }

  @override
  Future<Map<String, dynamic>> updateFarm(
    String id,
    Map<String, dynamic> input,
  ) async {
    await _d('farms', id).update({
      'name': '${input['name']}'.trim(),
      'location': '${input['location']}'.trim(),
      'description': '${input['description'] ?? ''}'.trim(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    final snap = await _d('farms', id).get();
    return _map(snap);
  }

  @override
  Future<void> archiveFarm(String id) async {
    final farmRef = _d('farms', id);
    final shedRows = await _query(_c('sheds').where('farmId', isEqualTo: id));
    if (shedRows.length > 499)
      throw StateError(
        'This farm has too many sheds to archive in one operation.',
      );
    for (final shed in shedRows) {
      final guard = await _d('activeBatches', '${shed['id']}').get();
      if (guard.exists)
        throw StateError(
          'Complete all active batches before archiving this farm.',
        );
    }
    await farmRef.update({
      'isActive': false,
      'updatedAt': FieldValue.serverTimestamp(),
    });
    final activeSheds = shedRows
        .where((row) => row['status'] == 'Active')
        .toList();
    for (var i = 0; i < activeSheds.length; i += 8) {
      final batch = firestore.batch();
      for (final shed in activeSheds.skip(i).take(8)) {
        batch.update(_d('sheds', '${shed['id']}'), {
          'status': 'Archived',
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();
    }
  }

  @override
  Future<List<Map<String, dynamic>>> farmManagers(String farmId) async {
    final profile = await _profile();
    var query = _c(
      'farmManagerAssignments',
    ).where('farmId', isEqualTo: farmId).where('isActive', isEqualTo: true);
    final canViewTeam = const [
      'FarmOwner',
      'SuperAdmin',
    ].contains(profile['role']);
    if (!canViewTeam) query = query.where('managerUid', isEqualTo: _uid);
    final assignments = await _query(query);
    final members = <Map<String, dynamic>>[];
    for (final assignment in assignments) {
      final uid = assignment['managerUid'] as String;
      var details = assignment;
      if (assignment['fullName'] == null && profile['role'] == 'SuperAdmin') {
        final member = await _d('users', uid).get();
        details = {...assignment, ...?member.data()};
      }
      members.add({
        ...details,
        'uid': uid,
        'fullName': details['fullName'] ?? uid,
        'email': details['email'] ?? '',
      });
    }
    return members;
  }

  @override
  Future<String> createTeamInvite(
    String farmId,
    Map<String, dynamic> input,
  ) async {
    final role = '${input['role']}';
    if (role != 'FarmManager' && role != 'FarmStaff')
      throw StateError('Choose Farm Manager or Farm Staff.');
    final phone = '${input['phoneNumber']}'.trim();
    if (!RegExp(r'^\+[1-9]\d{7,14}$').hasMatch(phone))
      throw StateError('Enter a unique phone number in international format.');
    final existingReservation = await _d('uniquePhoneNumbers', phone).get();
    if (existingReservation.exists)
      throw StateError('That phone number is already assigned to an account.');
    final ref = _c('teamInvites').doc();
    await ref.set({
      'farmId': farmId,
      'email': '${input['email']}'.trim().toLowerCase(),
      'fullName': '${input['fullName']}'.trim(),
      'phoneNumber': phone,
      'role': role,
      'ownerUid': _uid,
      'createdAt': FieldValue.serverTimestamp(),
    });
    return ref.id;
  }

  @override
  Future<Map<String, dynamic>> createTeamMember(
    String farmId,
    Map<String, dynamic> input,
  ) async {
    final secondaryAuth = auth is FirebaseSmartAuth
        ? await (auth as FirebaseSmartAuth).provisioningAuth()
        : null;
    if (secondaryAuth?.currentUser == null)
      throw StateError('The new team account is not signed in. Try again.');
    final memberDb = FirebaseFirestore.instanceFor(app: secondaryAuth!.app);
    final uid = secondaryAuth.currentUser!.uid;
    final inviteRef = memberDb
        .collection('teamInvites')
        .doc('${input['inviteId']}');
    final userRef = memberDb.collection('users').doc(uid);
    final farmIdFromInvite = farmId;
    final assignRef = memberDb
        .collection('farmManagerAssignments')
        .doc('${farmIdFromInvite}_$uid');
    final phone = '${input['phoneNumber']}'.trim();
    final inviteSnap = await inviteRef.get();
    final invite = inviteSnap.data();
    if (!inviteSnap.exists ||
        invite == null ||
        invite['farmId'] != farmId ||
        invite['email'] != secondaryAuth.currentUser!.email?.toLowerCase()) {
      throw StateError('The farm invitation does not match this team account.');
    }
    final batch = memberDb.batch();
    batch.set(userRef, {
      'uid': uid,
      'farmId': farmId,
      'fullName': invite['fullName'],
      'email': invite['email'],
      'phoneNumber': phone,
      'role': invite['role'],
      'preferredLanguage': 'en',
      'isActive': true,
      'mustChangePassword': true,
      'teamInviteId': inviteSnap.id,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    batch.set(assignRef, {
      'id': assignRef.id,
      'farmId': farmId,
      'managerUid': uid,
      'fullName': invite['fullName'],
      'email': invite['email'],
      'phoneNumber': phone,
      'role': invite['role'],
      'assignedBy': invite['ownerUid'],
      'assignedAt': FieldValue.serverTimestamp(),
      'isActive': true,
    });
    batch.set(memberDb.collection('uniquePhoneNumbers').doc(phone), {
      'uid': uid,
      'phoneNumber': phone,
      'createdAt': FieldValue.serverTimestamp(),
    });
    batch.delete(inviteRef);
    await batch.commit();
    return {'uid': uid, 'farmId': farmId, 'role': invite['role']};
  }

  @override
  Future<void> assignManager(String farmId, String managerUid) async {
    final farmRef = _d('farms', farmId);
    final assignmentRef = _d('farmManagerAssignments', '${farmId}_$managerUid');
    final farm = await farmRef.get();
    if (!farm.exists || farm.data()?['isActive'] != true) {
      throw StateError('Select an active farm.');
    }
    await assignmentRef.set({
      'id': assignmentRef.id,
      'farmId': farmId,
      'managerUid': managerUid,
      'fullName': managerUid,
      'email': '',
      'phoneNumber': '',
      'role': 'FarmManager',
      'assignedBy': _uid,
      'assignedAt': FieldValue.serverTimestamp(),
      'isActive': true,
    });
  }

  @override
  Future<void> removeManager(String farmId, String managerUid) async {
    await _d(
      'farmManagerAssignments',
      '${farmId}_$managerUid',
    ).update({'isActive': false});
  }

  @override
  Future<Map<String, dynamic>> createShed(Map<String, dynamic> input) async {
    final ref = _c('sheds').doc();
    final now = DateTime.now().toUtc().toIso8601String();
    await ref.set({
      'id': ref.id,
      'farmId': '${input['farmId']}',
      'name': '${input['name']}'.trim(),
      'capacity': input['capacity'],
      'shedType': '${input['shedType'] ?? 'EC Broiler'}',
      'status': 'Active',
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    return {
      'id': ref.id,
      ...input,
      'status': 'Active',
      'createdAt': now,
      'updatedAt': now,
    };
  }

  @override
  Future<Map<String, dynamic>> updateShed(
    String id,
    Map<String, dynamic> input,
  ) async {
    await _d('sheds', id).update({
      'name': '${input['name']}'.trim(),
      'capacity': input['capacity'],
      'updatedAt': FieldValue.serverTimestamp(),
    });
    return _map(await _d('sheds', id).get());
  }

  @override
  Future<void> archiveShed(String id) async {
    final shedRef = _d('sheds', id);
    final guardRef = _d('activeBatches', id);
    await firestore.runTransaction((tx) async {
      final shed = await tx.get(shedRef);
      final guard = await tx.get(guardRef);
      if (!shed.exists || shed.data()?['status'] != 'Active')
        throw StateError('Shed is already archived.');
      if (guard.exists)
        throw StateError(
          'Complete the active batch before archiving this shed.',
        );
      tx.update(shedRef, {
        'status': 'Archived',
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
  }

  @override
  Future<Map<String, dynamic>> createBatch(Map<String, dynamic> input) async {
    final shedId = '${input['shedId']}';
    final guardRef = _d('activeBatches', shedId);
    final shedRef = _d('sheds', shedId);
    final ref = _c('batches').doc();
    final now = DateTime.now().toUtc().toIso8601String();
    await firestore.runTransaction((tx) async {
      final guard = await tx.get(guardRef);
      final shed = await tx.get(shedRef);
      if (guard.exists)
        throw StateError('This shed already has an active batch.');
      if (!shed.exists || shed.data()?['status'] != 'Active')
        throw StateError('Select an active shed.');
      tx.set(ref, {
        'id': ref.id,
        'shedId': shedId,
        'batchCode': '${input['batchCode']}'.trim(),
        'breed': '${input['breed']}',
        'placementDate': '${input['placementDate']}',
        'initialBirdCount': input['initialBirdCount'],
        'status': 'Active',
        'completionDate': '',
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });
      tx.set(guardRef, {
        'batchId': ref.id,
        'createdAt': FieldValue.serverTimestamp(),
      });
    });
    return {
      'id': ref.id,
      ...input,
      'status': 'Active',
      'completionDate': '',
      'createdAt': now,
      'updatedAt': now,
    };
  }

  @override
  Future<Map<String, dynamic>> updateBatch(
    String id,
    Map<String, dynamic> input,
  ) async {
    await _d('batches', id).update({
      'batchCode': '${input['batchCode']}'.trim(),
      'breed': '${input['breed']}',
      'placementDate': '${input['placementDate']}',
      'initialBirdCount': input['initialBirdCount'],
      'updatedAt': FieldValue.serverTimestamp(),
    });
    return _map(await _d('batches', id).get());
  }

  @override
  Future<void> completeBatch(String id) async {
    final ref = _d('batches', id);
    await firestore.runTransaction((tx) async {
      final current = await tx.get(ref);
      if (!current.exists || current.data()?['status'] != 'Active')
        throw StateError('Only an active batch can be completed.');
      final guardRef = _d('activeBatches', '${current.data()?['shedId']}');
      final guard = await tx.get(guardRef);
      tx.update(ref, {
        'status': 'Completed',
        'completionDate': DateTime.now().toUtc().toIso8601String().substring(
          0,
          10,
        ),
        'updatedAt': FieldValue.serverTimestamp(),
      });
      if (guard.exists) tx.delete(guardRef);
    });
  }

  @override
  Future<void> updateLanguage(
    String language,
    Map<String, dynamic>? profile,
  ) async {
    if (profile == null) return;
    await updateProfile({
      'fullName': profile['fullName'],
      'phoneNumber': profile['phoneNumber'],
      'preferredLanguage': language,
    });
  }

  @override
  Future<Map<String, dynamic>> updateProfile(Map<String, dynamic> input) async {
    final ref = _d('users', _uid);
    final uid = _uid;
    final requestedPhone = '${input['phoneNumber'] ?? ''}'.trim();
    await firestore.runTransaction((tx) async {
      final current = await tx.get(ref);
      if (!current.exists) throw StateError('Your user profile is missing.');
      final oldPhone = '${current.data()?['phoneNumber'] ?? ''}';
      DocumentSnapshot<Map<String, dynamic>>? oldReservation;
      if (oldPhone.isNotEmpty && oldPhone != requestedPhone) {
        oldReservation = await tx.get(_d('uniquePhoneNumbers', oldPhone));
      }
      if (requestedPhone.isNotEmpty && requestedPhone != oldPhone) {
        final newReservation = await tx.get(
          _d('uniquePhoneNumbers', requestedPhone),
        );
        if (newReservation.exists)
          throw StateError(
            'That phone number is already assigned to an account.',
          );
      }
      tx.update(ref, {
        'fullName': '${input['fullName']}'.trim(),
        'phoneNumber': requestedPhone,
        'preferredLanguage': '${input['preferredLanguage'] ?? 'en'}',
        'updatedAt': FieldValue.serverTimestamp(),
      });
      if (requestedPhone.isNotEmpty && requestedPhone != oldPhone) {
        tx.set(_d('uniquePhoneNumbers', requestedPhone), {
          'uid': uid,
          'phoneNumber': requestedPhone,
          'createdAt': FieldValue.serverTimestamp(),
        });
      }
      if (oldReservation?.exists == true) {
        tx.delete(_d('uniquePhoneNumbers', oldPhone));
      }
    });
    return _profile();
  }

  @override
  Future<List<Map<String, dynamic>>> users() async {
    await _profile();
    return _query(_c('users'));
  }

  @override
  Future<Map<String, dynamic>> createUser(Map<String, dynamic> input) async {
    final profile = await _profile();
    if (profile['role'] != 'SuperAdmin')
      throw StateError('Only Super Admins can create application users.');
    final secondary = auth is FirebaseSmartAuth
        ? await (auth as FirebaseSmartAuth).provisioningAuth()
        : null;
    if (secondary == null)
      throw StateError('Firebase account provisioning is unavailable.');
    UserCredential credential;
    try {
      credential = await secondary.createUserWithEmailAndPassword(
        email: '${input['email']}'.trim(),
        password: 'farm1234',
      );
      await credential.user?.updateDisplayName('${input['fullName']}'.trim());
      final uid = credential.user!.uid;
      final userDoc = _d('users', uid);
      final writeBatch = firestore.batch();
      writeBatch.set(userDoc, {
        'uid': uid,
        'fullName': '${input['fullName']}'.trim(),
        'email': '${input['email']}'.trim(),
        'phoneNumber': '${input['phoneNumber'] ?? ''}'.trim(),
        'role': '${input['role']}',
        'preferredLanguage': 'en',
        'isActive': true,
        'mustChangePassword': true,
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });
      final phone = '${input['phoneNumber'] ?? ''}'.trim();
      if (phone.isNotEmpty) {
        writeBatch.set(_d('uniquePhoneNumbers', phone), {
          'uid': uid,
          'phoneNumber': phone,
          'createdAt': FieldValue.serverTimestamp(),
        });
      }
      await writeBatch.commit();
      return {
        'uid': uid,
        'role': input['role'],
        'message': 'Account created. Initial password: farm1234',
      };
    } finally {
      await secondary.signOut();
    }
  }

  @override
  Future<void> setUserStatus(String uid, bool isActive) async {
    await _d(
      'users',
      uid,
    ).update({'isActive': isActive, 'updatedAt': FieldValue.serverTimestamp()});
  }

  @override
  Future<void> markPasswordChanged() async {
    await _d('users', _uid).update({
      'mustChangePassword': false,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  @override
  Future<void> clearCache() async {
    staleData = false;
  }
}

const _english = <String, String>{
  'dashboard': 'Dashboard',
  'farms': 'My farms',
  'sheds': 'My sheds',
  'batches': 'Batches',
  'profile': 'Profile',
  'refresh': 'Refresh',
  'offline': 'Offline · showing saved information',
  'monitoring': 'Shed environment',
  'noActiveSheds': 'No active sheds to monitor.',
  'emptyFarms': 'No farms assigned yet.',
  'emptySheds': 'No sheds found.',
  'emptyBatches': 'No batches yet.',
  'login': 'Sign in',
  'email': 'Email',
  'password': 'Password',
  'forgot': 'Forgot password?',
  'submit': 'Sign in',
  'logout': 'Log out',
  'createBatch': 'Create batch',
  'complete': 'Complete batch',
  'placement': 'Placement date',
  'birds': 'Initial bird count',
  'breed': 'Breed',
  'batchCode': 'Batch code',
  'language': 'Language',
  'english': 'English',
  'urdu': 'اردو',
  'retry': 'Try again',
  'loading': 'Loading…',
  'home': 'Farm overview',
  'capacity': 'Capacity',
  'status': 'Status',
};
const _urdu = <String, String>{
  'dashboard': 'ڈیش بورڈ',
  'farms': 'میرے فارم',
  'sheds': 'میرے شیڈ',
  'batches': 'بیچز',
  'profile': 'پروفائل',
  'refresh': 'تازہ کریں',
  'offline': 'آف لائن · محفوظ معلومات دکھائی جا رہی ہیں',
  'monitoring': 'شیڈ کا ماحول',
  'noActiveSheds': 'نگرانی کے لیے کوئی فعال شیڈ موجود نہیں۔',
  'emptyFarms': 'ابھی کوئی فارم تفویض نہیں ہوا۔',
  'emptySheds': 'کوئی شیڈ نہیں ملا۔',
  'emptyBatches': 'ابھی کوئی بیچ نہیں۔',
  'login': 'سائن اِن',
  'email': 'ای میل',
  'password': 'پاس ورڈ',
  'forgot': 'پاس ورڈ بھول گئے؟',
  'submit': 'سائن اِن',
  'logout': 'لاگ آؤٹ',
  'createBatch': 'بیچ بنائیں',
  'complete': 'بیچ مکمل کریں',
  'placement': 'پلیسمنٹ کی تاریخ',
  'birds': 'ابتدائی پرندوں کی تعداد',
  'breed': 'نسل',
  'batchCode': 'بیچ کوڈ',
  'language': 'زبان',
  'english': 'English',
  'urdu': 'اردو',
  'retry': 'دوبارہ کوشش',
  'loading': 'لوڈ ہو رہا ہے…',
  'home': 'فارم کا خلاصہ',
  'capacity': 'گنجائش',
  'status': 'حالت',
};

class SmartPoultryApp extends StatefulWidget {
  const SmartPoultryApp({super.key, required this.auth, PlatformData? data})
    : data = data;
  final SmartAuth auth;
  final PlatformData? data;
  @override
  State<SmartPoultryApp> createState() => _SmartPoultryAppState();
}

class _SmartPoultryAppState extends State<SmartPoultryApp> {
  late final PlatformData data =
      widget.data ?? FirebasePlatformData(widget.auth);
  String language = 'en';
  String t(String key) => (language == 'ur' ? _urdu : _english)[key] ?? key;
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'SmartPoultry',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: const Color(0xff315f3c),
        surface: const Color(0xfffbfbf7),
      ),
      scaffoldBackgroundColor: const Color(0xfff4f5ef),
      appBarTheme: const AppBarTheme(
        backgroundColor: Color(0xfffbfbf7),
        foregroundColor: Color(0xff24372a),
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        centerTitle: false,
      ),
      cardTheme: CardThemeData(
        color: const Color(0xfffffffB),
        elevation: 0,
        margin: const EdgeInsets.only(bottom: 12),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: Color(0xffe6e9df)),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: const Color(0xfffffffB),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: Color(0xffdfe4da)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: Color(0xffdfe4da)),
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 15,
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: const Color(0xfffffffB),
        indicatorColor: const Color(0xffe6eee1),
        labelTextStyle: WidgetStateProperty.resolveWith(
          (states) => TextStyle(
            fontSize: 11,
            fontWeight: states.contains(WidgetState.selected)
                ? FontWeight.w700
                : FontWeight.w500,
          ),
        ),
      ),
    ),
    builder: (context, child) => Directionality(
      textDirection: language == 'ur' ? TextDirection.rtl : TextDirection.ltr,
      child: child ?? const SizedBox.shrink(),
    ),
    home: StreamBuilder<bool>(
      stream: widget.auth.changes,
      initialData: widget.auth.signedIn,
      builder: (context, snapshot) {
        if (snapshot.data != true)
          return LoginScreen(auth: widget.auth, data: data, t: t);
        return MainShell(
          auth: widget.auth,
          data: data,
          t: t,
          language: language,
          onLanguage: (v) => setState(() => language = v),
        );
      },
    ),
  );
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({
    super.key,
    required this.auth,
    required this.data,
    required this.t,
  });
  final SmartAuth auth;
  final PlatformData data;
  final String Function(String) t;
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final form = GlobalKey<FormState>();
  final email = TextEditingController();
  final password = TextEditingController();
  bool busy = false;
  String? error;
  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (!form.currentState!.validate()) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      // Firebase auth state changes immediately after credentials are accepted.
      // Let the authenticated shell load the API profile and display any API
      // error there; a temporary API/network failure must not sign the user out.
      await widget.auth.signIn(email.text, password.text);
    } catch (_) {
      if (mounted)
        setState(
          () => error =
              'Sign-in failed. Check your email and password, then try again.',
        );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> reset() async {
    if (email.text.trim().isEmpty) {
      setState(() => error = 'Enter your email first.');
      return;
    }
    try {
      await widget.auth.resetPassword(email.text);
    } catch (_) {
      /* Keep the public response generic. */
    }
    if (mounted)
      setState(
        () => error =
            'If the account is eligible, reset instructions will be sent.',
      );
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 430),
              child: Card(
                margin: const EdgeInsets.all(20),
                child: Padding(
                  padding: const EdgeInsets.all(28),
                  child: Form(
                    key: form,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Container(
                          width: 58,
                          height: 58,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: const Color(0xffe8f0e4),
                            borderRadius: BorderRadius.circular(18),
                          ),
                          child: Icon(
                            Icons.agriculture_rounded,
                            color: colors.primary,
                            size: 34,
                          ),
                        ),
                        const SizedBox(height: 20),
                        Text(
                          'SMARTPOULTRY WORKSPACE',
                          style: Theme.of(context).textTheme.labelSmall
                              ?.copyWith(
                                color: colors.primary,
                                fontWeight: FontWeight.w800,
                                letterSpacing: 1.4,
                              ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Welcome back',
                          style: Theme.of(context).textTheme.headlineMedium
                              ?.copyWith(fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 7),
                        Text(
                          'Sign in to continue caring for your farms and flocks.',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: const Color(0xff718074)),
                        ),
                        const SizedBox(height: 20),
                        if (error != null)
                          Container(
                            margin: const EdgeInsets.only(bottom: 12),
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: const Color(0xfff9e9e6),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              error!,
                              style: const TextStyle(color: Color(0xff914b43)),
                            ),
                          ),
                        TextFormField(
                          controller: email,
                          decoration: InputDecoration(
                            labelText: widget.t('email'),
                          ),
                          keyboardType: TextInputType.emailAddress,
                          validator: (v) => v == null || !v.contains('@')
                              ? 'Enter a valid email.'
                              : null,
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: password,
                          decoration: InputDecoration(
                            labelText: widget.t('password'),
                          ),
                          obscureText: true,
                          validator: (v) => v == null || v.length < 6
                              ? 'Enter your password.'
                              : null,
                        ),
                        Align(
                          alignment: AlignmentDirectional.centerEnd,
                          child: TextButton(
                            onPressed: busy ? null : reset,
                            child: Text(widget.t('forgot')),
                          ),
                        ),
                        FilledButton(
                          onPressed: busy ? null : submit,
                          child: busy
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : Text(widget.t('submit')),
                        ),
                        TextButton(
                          onPressed: busy
                              ? null
                              : () => Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => OwnerRegistrationScreen(
                                      auth: widget.auth,
                                      data: widget.data,
                                    ),
                                  ),
                                ),
                          child: const Text('Create your farm account'),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class OwnerRegistrationScreen extends StatefulWidget {
  const OwnerRegistrationScreen({
    super.key,
    required this.auth,
    required this.data,
  });
  final SmartAuth auth;
  final PlatformData data;

  @override
  State<OwnerRegistrationScreen> createState() =>
      _OwnerRegistrationScreenState();
}

class _OwnerRegistrationScreenState extends State<OwnerRegistrationScreen> {
  final form = GlobalKey<FormState>();
  final fullName = TextEditingController();
  final email = TextEditingController();
  final phone = TextEditingController();
  final password = TextEditingController();
  final confirmPassword = TextEditingController();
  bool busy = false;
  String? error;

  @override
  void dispose() {
    fullName.dispose();
    email.dispose();
    phone.dispose();
    password.dispose();
    confirmPassword.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (!form.currentState!.validate()) return;
    if (password.text != confirmPassword.text) {
      setState(() => error = 'The passwords do not match.');
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      try {
        final token = await widget.auth.createOwnerToken(
          email.text,
          password.text,
          fullName.text,
        );
        await widget.data.registerOwner({
          'fullName': fullName.text.trim(),
          'phoneNumber': phone.text.trim().isEmpty ? null : phone.text.trim(),
        }, token);
      } finally {
        await widget.auth.completeTeamMemberProvisioning();
      }
      await widget.auth.signIn(email.text, password.text);
      if (mounted) {
        Navigator.of(context).popUntil((route) => route.isFirst);
      }
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Create your farm account')),
    body: Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 560),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Form(
              key: form,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TextFormField(
                    controller: fullName,
                    maxLength: 120,
                    decoration: const InputDecoration(labelText: 'Your name'),
                    validator: (value) => value == null || value.trim().isEmpty
                        ? 'Enter your name.'
                        : null,
                  ),
                  TextFormField(
                    controller: email,
                    maxLength: 254,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(labelText: 'Email'),
                    validator: (value) => value == null || !value.contains('@')
                        ? 'Enter a valid email.'
                        : null,
                  ),
                  TextFormField(
                    controller: phone,
                    maxLength: 40,
                    keyboardType: TextInputType.phone,
                    decoration: const InputDecoration(
                      labelText: 'Phone (optional)',
                    ),
                  ),
                  TextFormField(
                    controller: password,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'Password'),
                    validator: (value) => value == null || value.length < 8
                        ? 'Use at least 8 characters.'
                        : null,
                  ),
                  TextFormField(
                    controller: confirmPassword,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Confirm password',
                    ),
                  ),
                  if (error != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      error!,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.error,
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: busy ? null : submit,
                    child: busy
                        ? const CircularProgressIndicator()
                        : const Text('Create farm account'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class MainShell extends StatefulWidget {
  const MainShell({
    super.key,
    required this.auth,
    required this.data,
    required this.t,
    required this.language,
    required this.onLanguage,
  });
  final SmartAuth auth;
  final PlatformData data;
  final String Function(String) t;
  final String language;
  final ValueChanged<String> onLanguage;
  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int tab = 0;
  bool loading = true, stale = false;
  bool _passwordPromptShown = false;
  String? error;
  Map<String, dynamic>? profile, summary;
  List<Map<String, dynamic>> farms = [], sheds = [], batches = [];
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    widget.data.beginRefresh();
    setState(() {
      loading = true;
      error = null;
    });
    try {
      profile = await widget.data.me();
      final language = profile?['preferredLanguage'];
      if ((language == 'en' || language == 'ur') && language != widget.language)
        widget.onLanguage(language as String);
      summary = await widget.data.dashboard();
      farms = await widget.data.farms();
      sheds = await widget.data.sheds();
      batches = await widget.data.batches();
      stale = widget.data.staleData;
    } catch (e) {
      if (e is ApiFailure && (e.statusCode == 401 || e.statusCode == 403)) {
        profile = null;
        summary = null;
        farms = [];
        sheds = [];
        batches = [];
      }
      error = e.toString();
      stale = widget.data.staleData;
    }
    if (mounted) setState(() => loading = false);
    if (mounted &&
        !stale &&
        profile?['mustChangePassword'] == true &&
        !_passwordPromptShown) {
      _passwordPromptShown = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _showPasswordDialog(initial: true);
      });
    }
  }

  Future<void> _showPasswordDialog({bool initial = false}) async {
    final current = TextEditingController();
    final next = TextEditingController();
    final confirmation = TextEditingController();
    var busy = false;
    String? error;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: Text(
            initial ? 'Change your initial password' : 'Change password',
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  initial
                      ? 'This team account starts with the shared password farm1234. Set a password only you know.'
                      : 'Enter your current password and choose a new password.',
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: current,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'Current password',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: next,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'New password (8+ characters)',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: confirmation,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'Confirm new password',
                  ),
                ),
                if (error != null) ...[
                  const SizedBox(height: 10),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Text(
                      error!,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.error,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: busy ? null : () => Navigator.pop(dialogContext),
              child: Text(initial ? 'Later' : 'Cancel'),
            ),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      if (current.text.isEmpty || next.text.length < 8) {
                        setDialogState(
                          () => error =
                              'Enter your current password and a new password with at least 8 characters.',
                        );
                        return;
                      }
                      if (next.text != confirmation.text) {
                        setDialogState(
                          () => error = 'The new passwords do not match.',
                        );
                        return;
                      }
                      if (next.text == current.text) {
                        setDialogState(
                          () => error =
                              'Choose a new password different from the current one.',
                        );
                        return;
                      }
                      setDialogState(() {
                        busy = true;
                        error = null;
                      });
                      try {
                        await widget.auth.changePassword(
                          current.text,
                          next.text,
                        );
                        await widget.data.markPasswordChanged();
                        if (!mounted || !dialogContext.mounted) return;
                        setState(() {
                          if (profile != null)
                            profile!['mustChangePassword'] = false;
                        });
                        Navigator.pop(dialogContext);
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Your password has been changed.'),
                          ),
                        );
                      } catch (e) {
                        setDialogState(() {
                          busy = false;
                          error = e.toString();
                        });
                      }
                    },
              child: busy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Change password'),
            ),
          ],
        ),
      ),
    );
    current.dispose();
    next.dispose();
    confirmation.dispose();
  }

  Future<void> refresh() async => load();
  @override
  Widget build(BuildContext context) {
    final t = widget.t;
    final pages = <Widget>[
      _dashboard(),
      _farms(),
      _sheds(),
      _batches(),
      _profile(),
      if (_canManageFarm()) _TeamWorkspace(auth: widget.auth, data: widget.data,
          farms: farms, isAdmin: _isAdmin()),
    ];
    final currentTab = tab < pages.length ? tab : 0;
    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            Container(
              width: 35,
              height: 35,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: const Color(0xffe8f0e4),
                borderRadius: BorderRadius.circular(11),
              ),
              child: Icon(
                Icons.agriculture_rounded,
                color: Theme.of(context).colorScheme.primary,
                size: 22,
              ),
            ),
            const SizedBox(width: 10),
            const Text('SmartPoultry'),
          ],
        ),
        actions: [
          IconButton(
            onPressed: refresh,
            tooltip: t('refresh'),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: refresh,
        child: loading
            ? ListView(
                children: [
                  const SizedBox(height: 180),
                  const Center(child: CircularProgressIndicator()),
                  Center(
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Text(t('loading')),
                    ),
                  ),
                ],
              )
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (stale)
                    Container(
                      padding: const EdgeInsets.all(12),
                      margin: const EdgeInsets.only(bottom: 12),
                      decoration: BoxDecoration(
                        color: Colors.amber.shade100,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(t('offline')),
                    ),
                  if (error != null)
                    Card(
                      child: ListTile(
                        leading: const Icon(Icons.cloud_off),
                        title: Text(error!),
                        trailing: TextButton(
                          onPressed: refresh,
                          child: Text(t('retry')),
                        ),
                      ),
                    ),
                  pages[currentTab],
                ],
              ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: currentTab,
        onDestinationSelected: (v) => setState(() => tab = v),
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.space_dashboard_outlined),
            label: t('dashboard'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.home_work_outlined),
            label: t('farms'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.domain_outlined),
            label: t('sheds'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.groups_2_outlined),
            label: t('batches'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.person_outline),
            label: t('profile'),
          ),
          if (_canManageFarm())
            const NavigationDestination(icon: Icon(Icons.person_add_alt), label: 'Team'),
        ],
      ),
    );
  }

  Widget _metric(String title, dynamic value, IconData icon) => Card(
    child: Padding(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.labelMedium?.copyWith(
                    color: const Color(0xff718074),
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              const SizedBox(width: 6),
              Container(
                width: 31,
                height: 31,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: const Color(0xffeaf1e6),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(
                  icon,
                  size: 17,
                  color: Theme.of(context).colorScheme.primary,
                ),
              ),
            ],
          ),
          Text(
            '$value',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
              color: const Color(0xff26382b),
              fontWeight: FontWeight.w700,
              letterSpacing: -1,
            ),
          ),
        ],
      ),
    ),
  );
  Widget _dashboard() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(
        'FARM OPERATIONS',
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
          color: const Color(0xff6f8c67),
          fontWeight: FontWeight.w800,
          letterSpacing: 1.4,
        ),
      ),
      const SizedBox(height: 5),
      Text(
        widget.t('home'),
        style: Theme.of(context).textTheme.headlineSmall?.copyWith(
          color: const Color(0xff26382b),
          fontWeight: FontWeight.w700,
        ),
      ),
      const SizedBox(height: 15),
      Container(
        constraints: const BoxConstraints(minHeight: 145),
        padding: const EdgeInsets.fromLTRB(18, 17, 12, 17),
        decoration: BoxDecoration(
          gradient: const LinearGradient(
            colors: [Color(0xffe8f0e2), Color(0xfff2f1e7)],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: const Color(0xffdce7d5)),
        ),
        child: Row(
          children: [
            Expanded(
              flex: 3,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'WELCOME TO YOUR WORKSPACE',
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: const Color(0xff6f8c67),
                      fontWeight: FontWeight.w800,
                      letterSpacing: 1,
                    ),
                  ),
                  const SizedBox(height: 9),
                  Text(
                    'Healthy flocks begin with thoughtful everyday care.',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      color: const Color(0xff294331),
                      fontWeight: FontWeight.w700,
                      height: 1.2,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Your farms and flocks, all in one place.',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: const Color(0xff718074),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              flex: 2,
              child: SizedBox(
                height: 110,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    Align(
                      alignment: Alignment.topRight,
                      child: Container(
                        width: 32,
                        height: 32,
                        decoration: const BoxDecoration(
                          color: Color(0xffe5bf6c),
                          shape: BoxShape.circle,
                        ),
                      ),
                    ),
                    Align(
                      alignment: Alignment.bottomCenter,
                      child: Container(
                        height: 37,
                        decoration: BoxDecoration(
                          color: const Color(0xff9eb594),
                          borderRadius: BorderRadius.circular(60),
                        ),
                      ),
                    ),
                    Icon(
                      Icons.egg_alt_rounded,
                      size: 78,
                      color: const Color(0xff47734c).withValues(alpha: .88),
                    ),
                    const Positioned(
                      bottom: 24,
                      right: 8,
                      child: Icon(
                        Icons.spa_rounded,
                        size: 28,
                        color: Color(0xff6f8c67),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
      const SizedBox(height: 12),
      LayoutBuilder(
        builder: (context, constraints) => GridView.count(
          crossAxisCount: constraints.maxWidth >= 600 ? 3 : 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          crossAxisSpacing: 10,
          mainAxisSpacing: 0,
          childAspectRatio: 1.5,
          children: [
            _metric(
              widget.t('farms'),
              summary?['farmCount'] ?? farms.length,
              Icons.home_work_outlined,
            ),
            _metric(
              widget.t('sheds'),
              summary?['shedCount'] ?? sheds.length,
              Icons.domain_outlined,
            ),
            _metric(
              'Active sheds',
              summary?['activeShedCount'] ?? 0,
              Icons.check_circle_outline,
            ),
            _metric(
              'Active batches',
              summary?['activeBatchCount'] ?? 0,
              Icons.groups_2_outlined,
            ),
            _metric(
              'Initially placed birds',
              summary?['initiallyPlacedBirdCount'] ?? 0,
              Icons.flutter_dash,
            ),
          ],
        ),
      ),
      Row(
        children: [
          Expanded(
            child: Text(
              'Recent farms',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                color: const Color(0xff26382b),
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          TextButton(
            onPressed: () => setState(() => tab = 1),
            child: Text(widget.t('farms')),
          ),
        ],
      ),
      if (farms.isEmpty)
        Card(
          child: ListTile(
            leading: const CircleAvatar(
              backgroundColor: Color(0xffeaf1e6),
              child: Icon(Icons.home_work_outlined, color: Color(0xff47734c)),
            ),
            title: const Text('Your farm list will appear here'),
            subtitle: const Text('No farms to show yet.'),
          ),
        )
      else
        for (final farm in farms.take(3))
          Card(
            child: ListTile(
              leading: const CircleAvatar(
                backgroundColor: Color(0xffeaf1e6),
                child: Icon(Icons.home_work_outlined, color: Color(0xff47734c)),
              ),
              title: Text('${farm['name'] ?? ''}'),
              subtitle: Text('${farm['location'] ?? ''}'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => FarmDetails(
                    auth: widget.auth,
                    data: widget.data,
                    farm: farm,
                    profile: profile,
                    t: widget.t,
                  ),
                ),
              ).then((_) => load()),
            ),
          ),
      _shedEnvironment(),
    ],
  );

  Widget _shedEnvironment() {
    final farmNames = {
      for (final farm in farms)
        if (farm['isActive'] != false) farm['id']: farm['name'],
    };
    final active = sheds.where((shed) =>
        shed['status'] == 'Active' && farmNames.containsKey(shed['farmId']));
    return Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ListTile(
            leading: const Icon(Icons.thermostat_outlined),
            title: Text(widget.t('monitoring')),
            subtitle: active.isEmpty ? Text(widget.t('noActiveSheds')) : null,
          ),
          for (final shed in active)
            Builder(builder: (context) {
              final reading = shed['environment'];
              final fields = reading is Map ? (reading['values'] ?? reading) : null;
              final time = reading is Map
                  ? DateTime.tryParse('${reading['recordedAt']}')?.toLocal()
                  : null;
              return ExpansionTile(
                key: PageStorageKey('environment-${shed['id']}'),
                title: Text("${shed['name']} · ${farmNames[shed['farmId']]}"),
                subtitle: Text(time == null
                    ? 'No readings yet'
                    : 'Recorded ${MaterialLocalizations.of(context).formatMediumDate(time)} · ${TimeOfDay.fromDateTime(time).format(context)}'),
                children: [
                  for (final metric in const [
                    ('Temperature', 'temperatureC', '°C'),
                    ('Relative humidity', 'humidityPercent', '%'),
                    ('Ammonia', 'ammoniaPpm', 'ppm'),
                    ('Carbon dioxide', 'carbonDioxidePpm', 'ppm'),
                    ('Air speed', 'airSpeedMps', 'm/s'),
                    ('Light', 'lightLux', 'lux'),
                  ])
                    ListTile(
                      dense: true,
                      title: Text(metric.$1),
                      trailing: Text(fields is Map && fields[metric.$2] is num
                          ? '${fields[metric.$2]} ${metric.$3}' : '—'),
                    ),
                ],
              );
            }),
        ],
      ),
    );
  }

  Widget _farms() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Row(
        children: [
          Expanded(
            child: Text(
              widget.t('farms'),
              style: Theme.of(context).textTheme.headlineSmall,
            ),
          ),
          if (_canManageFarm())
            FilledButton.icon(
              onPressed: widget.data.staleData ? null : () => _openFarmForm(),
              icon: const Icon(Icons.add),
              label: const Text('Create farm'),
            ),
        ],
      ),
      if (farms.isEmpty)
        Padding(
          padding: const EdgeInsets.all(24),
          child: Text(widget.t('emptyFarms')),
        )
      else
        for (final farm in farms)
          Card(
            child: ListTile(
              title: Text('${farm['name'] ?? ''}'),
              subtitle: Text('${farm['location'] ?? ''}'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => FarmDetails(
                    auth: widget.auth,
                    data: widget.data,
                    farm: farm,
                    profile: profile,
                    t: widget.t,
                  ),
                ),
              ).then((_) => load()),
            ),
          ),
    ],
  );

  Widget _sheds() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Row(
        children: [
          Expanded(
            child: Text(
              widget.t('sheds'),
              style: Theme.of(context).textTheme.headlineSmall,
            ),
          ),
          if (_canManageFarm())
            FilledButton.icon(
              onPressed: widget.data.staleData ? null : () => _openShedForm(),
              icon: const Icon(Icons.add),
              label: const Text('Create shed'),
            ),
        ],
      ),
      if (sheds.isEmpty)
        Padding(
          padding: const EdgeInsets.all(24),
          child: Text(widget.t('emptySheds')),
        )
      else
        for (final shed in sheds)
          Card(
            child: ListTile(
              title: Text('${shed['name'] ?? ''}'),
              subtitle: Text(
                '${widget.t('capacity')}: ${shed['capacity'] ?? '?'}',
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => ShedDetails(
                    data: widget.data,
                    shed: shed,
                    batches: batches,
                    profile: profile,
                    farms: farms,
                    t: widget.t,
                  ),
                ),
              ).then((_) => load()),
            ),
          ),
    ],
  );

  Widget _batches() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Row(
        children: [
          Expanded(
            child: Text(
              widget.t('batches'),
              style: Theme.of(context).textTheme.headlineSmall,
            ),
          ),
          if (_canOperate())
            FilledButton.icon(
              onPressed: widget.data.staleData
                  ? null
                  : () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => BatchForm(
                          data: widget.data,
                          sheds: sheds,
                          t: widget.t,
                        ),
                      ),
                    ).then((_) => load()),
              icon: const Icon(Icons.add),
              label: Text(widget.t('createBatch')),
            ),
        ],
      ),
      if (batches.isEmpty)
        Padding(
          padding: const EdgeInsets.all(24),
          child: Text(widget.t('emptyBatches')),
        )
      else
        for (final batch in batches)
          Card(
            child: ListTile(
              title: Text('${batch['batchCode'] ?? ''}'),
              subtitle: Text(
                '${batch['breed'] ?? ''} ? ${batch['initialBirdCount'] ?? 0} birds',
              ),
              trailing: Text('${batch['status'] ?? ''}'),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => BatchDetails(
                    data: widget.data,
                    batch: batch,
                    t: widget.t,
                    profile: profile,
                  ),
                ),
              ).then((_) => load()),
            ),
          ),
    ],
  );

  bool _isAdmin() => profile?['role'] == 'SuperAdmin';
  bool _canManageFarm() => _isAdmin() || profile?['role'] == 'FarmOwner';
  bool _canOperate() => const [
    'SuperAdmin',
    'FarmOwner',
    'FarmManager',
  ].contains(profile?['role']);

  Future<void> _openFarmForm({Map<String, dynamic>? farm}) async {
    var owners = <Map<String, dynamic>>[];
    if (farm == null && _isAdmin()) {
      try {
        owners = (await widget.data.users())
            .where(
              (user) => user['role'] == 'FarmOwner' && user['isActive'] == true,
            )
            .toList();
      } catch (e) {
        if (mounted) {
          ScaffoldMessenger.of(
            context,
          ).showSnackBar(SnackBar(content: Text(e.toString())));
        }
        return;
      }
    }
    if (!mounted) return;
    final saved = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) => FarmForm(
          data: widget.data,
          farm: farm,
          owners: owners,
          selfOwnerId: _isAdmin() ? null : widget.auth.uid,
        ),
      ),
    );
    if (saved == true) await load();
  }

  Future<void> _openShedForm({Map<String, dynamic>? shed}) async {
    final saved = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) => ShedForm(data: widget.data, farms: farms, shed: shed),
      ),
    );
    if (saved == true) await load();
  }

  Future<void> _openUserManagement() async {
    await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) => UserManagementScreen(data: widget.data),
      ),
    );
    await load();
  }

  Widget _profile() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(
        widget.t('profile'),
        style: Theme.of(context).textTheme.headlineSmall,
      ),
      if (_canManageFarm())
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: FilledButton.icon(
            onPressed: widget.data.staleData ? null : () => _openFarmForm(),
            icon: const Icon(Icons.add),
            label: const Text('Add farm'),
          ),
        ),
      Card(
        child: ListTile(
          leading: const CircleAvatar(child: Icon(Icons.person)),
          title: Text('${profile?['fullName'] ?? ''}'),
          subtitle: Text(
            '${profile?['email'] ?? ''}\n${profile?['role'] ?? ''}\n${profile?['phoneNumber'] ?? ''}',
          ),
          trailing: IconButton(
            tooltip: 'Edit profile',
            icon: const Icon(Icons.edit_outlined),
            onPressed: widget.data.staleData
                ? null
                : () async {
                    final updated = await Navigator.push<Map<String, dynamic>>(
                      context,
                      MaterialPageRoute(
                        builder: (_) => ProfileEditScreen(
                          data: widget.data,
                          profile: profile ?? const {},
                          language: widget.language,
                        ),
                      ),
                    );
                    if (updated != null && mounted) {
                      setState(() => profile = updated);
                      final language = updated['preferredLanguage'];
                      if (language == 'en' || language == 'ur') {
                        widget.onLanguage(language as String);
                      }
                    }
                  },
          ),
        ),
      ),
      Card(
        child: ListTile(
          title: Text(widget.t('language')),
          trailing: DropdownButton<String>(
            value: widget.language,
            onChanged: (v) async {
              if (v != null) {
                widget.onLanguage(v);
                try {
                  await widget.data.updateLanguage(v, profile);
                  profile?['preferredLanguage'] = v;
                } catch (e) {
                  if (!mounted) return;
                  ScaffoldMessenger.of(
                    context,
                  ).showSnackBar(SnackBar(content: Text(e.toString())));
                }
              }
            },
            items: [
              DropdownMenuItem(value: 'en', child: Text(widget.t('english'))),
              DropdownMenuItem(value: 'ur', child: Text(widget.t('urdu'))),
            ],
          ),
        ),
      ),
      if (_isAdmin())
        FilledButton.tonalIcon(
          onPressed: widget.data.staleData ? null : _openUserManagement,
          icon: const Icon(Icons.manage_accounts_outlined),
          label: const Text('People & access'),
        ),
      FilledButton.tonalIcon(
        onPressed: widget.data.staleData ? null : () => _showPasswordDialog(),
        icon: const Icon(Icons.password_outlined),
        label: const Text('Change password'),
      ),
      FilledButton.tonalIcon(
        onPressed: () async {
          await widget.auth.signOut();
          await widget.data.clearCache();
        },
        icon: const Icon(Icons.logout),
        label: Text(widget.t('logout')),
      ),
    ],
  );
}

class FarmForm extends StatefulWidget {
  const FarmForm({
    super.key,
    required this.data,
    required this.owners,
    this.selfOwnerId,
    this.farm,
  });
  final PlatformData data;
  final List<Map<String, dynamic>> owners;
  final String? selfOwnerId;
  final Map<String, dynamic>? farm;

  @override
  State<FarmForm> createState() => _FarmFormState();
}

class _FarmFormState extends State<FarmForm> {
  final form = GlobalKey<FormState>();
  late final name = TextEditingController(
    text: '${widget.farm?['name'] ?? ''}',
  );
  late final location = TextEditingController(
    text: '${widget.farm?['location'] ?? ''}',
  );
  late final description = TextEditingController(
    text: '${widget.farm?['description'] ?? ''}',
  );
  late String? ownerId =
      widget.selfOwnerId ?? widget.farm?['ownerId'] as String?;
  bool busy = false;
  String? error;

  @override
  void dispose() {
    name.dispose();
    location.dispose();
    description.dispose();
    super.dispose();
  }

  Future<void> save() async {
    if (!form.currentState!.validate()) return;
    if (widget.data.staleData) {
      setState(() => error = 'Reconnect to the server before changing farms.');
      return;
    }
    if (widget.farm == null && ownerId == null) {
      setState(() => error = 'Select an active farm owner.');
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final farmInput = {
        'name': name.text.trim(),
        'location': location.text.trim(),
        'description': description.text.trim(),
      };
      if (widget.farm == null) {
        await widget.data.createFarm({'ownerId': ownerId, 'farm': farmInput});
      } else {
        await widget.data.updateFarm('${widget.farm!['id']}', farmInput);
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.farm == null ? 'Create farm' : 'Edit farm'),
    ),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Form(
          key: form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (widget.farm == null && widget.selfOwnerId == null)
                DropdownButtonFormField<String>(
                  initialValue: ownerId,
                  decoration: const InputDecoration(labelText: 'Farm owner'),
                  items: widget.owners
                      .map(
                        (user) => DropdownMenuItem(
                          value: '${user['uid']}',
                          child: Text(
                            '${user['fullName']} · ${user['email']}',
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      )
                      .toList(),
                  onChanged: (value) => setState(() => ownerId = value),
                  validator: (value) =>
                      value == null ? 'Select an active farm owner.' : null,
                )
              else if (widget.farm != null)
                ListTile(
                  title: const Text('Farm owner'),
                  subtitle: Text('${widget.farm!['ownerId'] ?? ''}'),
                ),
              TextFormField(
                controller: name,
                maxLength: 100,
                decoration: const InputDecoration(labelText: 'Farm name'),
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Enter a farm name.'
                    : null,
              ),
              TextFormField(
                controller: location,
                maxLength: 200,
                decoration: const InputDecoration(labelText: 'Location'),
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Enter a location.'
                    : null,
              ),
              TextFormField(
                controller: description,
                maxLength: 1000,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Description (optional)',
                ),
              ),
              if (error != null)
                Text(
                  error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: busy ? null : save,
                child: busy
                    ? const CircularProgressIndicator()
                    : const Text('Save farm'),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class ShedForm extends StatefulWidget {
  const ShedForm({
    super.key,
    required this.data,
    required this.farms,
    this.shed,
    this.initialFarmId,
  });
  final PlatformData data;
  final List<Map<String, dynamic>> farms;
  final Map<String, dynamic>? shed;
  final String? initialFarmId;

  @override
  State<ShedForm> createState() => _ShedFormState();
}

class _ShedFormState extends State<ShedForm> {
  final form = GlobalKey<FormState>();
  late final name = TextEditingController(
    text: '${widget.shed?['name'] ?? ''}',
  );
  late final capacity = TextEditingController(
    text: '${widget.shed?['capacity'] ?? ''}',
  );
  late String? farmId =
      widget.shed?['farmId'] as String? ??
      widget.initialFarmId ??
      (widget.farms.length == 1 ? '${widget.farms.first['id']}' : null);
  bool busy = false;
  String? error;

  @override
  void dispose() {
    name.dispose();
    capacity.dispose();
    super.dispose();
  }

  Future<void> save() async {
    if (!form.currentState!.validate()) return;
    if (widget.data.staleData) {
      setState(() => error = 'Reconnect to the server before changing sheds.');
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final input = {
        'farmId': farmId,
        'name': name.text.trim(),
        'capacity': int.parse(capacity.text),
        'status': 'Active',
      };
      if (widget.shed == null) {
        await widget.data.createShed(input);
      } else {
        await widget.data.updateShed('${widget.shed!['id']}', input);
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.shed == null ? 'Create shed' : 'Edit shed'),
    ),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Form(
          key: form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              DropdownButtonFormField<String>(
                initialValue: farmId,
                decoration: const InputDecoration(labelText: 'Farm'),
                items: widget.farms
                    .map(
                      (farm) => DropdownMenuItem(
                        value: '${farm['id']}',
                        child: Text('${farm['name']}'),
                      ),
                    )
                    .toList(),
                onChanged: widget.shed == null
                    ? (value) => setState(() => farmId = value)
                    : null,
                validator: (value) =>
                    value == null ? 'Select an active farm.' : null,
              ),
              TextFormField(
                controller: name,
                maxLength: 100,
                decoration: const InputDecoration(labelText: 'Shed name'),
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Enter a shed name.'
                    : null,
              ),
              TextFormField(
                controller: capacity,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Capacity'),
                validator: (value) {
                  final parsed = int.tryParse(value ?? '');
                  return parsed == null || parsed < 1 || parsed > 1000000
                      ? 'Enter a capacity from 1 to 1,000,000.'
                      : null;
                },
              ),
              if (error != null)
                Text(
                  error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: busy ? null : save,
                child: busy
                    ? const CircularProgressIndicator()
                    : const Text('Save shed'),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class ProfileEditScreen extends StatefulWidget {
  const ProfileEditScreen({
    super.key,
    required this.data,
    required this.profile,
    required this.language,
  });
  final PlatformData data;
  final Map<String, dynamic> profile;
  final String language;

  @override
  State<ProfileEditScreen> createState() => _ProfileEditScreenState();
}

class _ProfileEditScreenState extends State<ProfileEditScreen> {
  final form = GlobalKey<FormState>();
  late final fullName = TextEditingController(
    text: '${widget.profile['fullName'] ?? ''}',
  );
  late final phone = TextEditingController(
    text: '${widget.profile['phoneNumber'] ?? ''}',
  );
  late String language = widget.language;
  bool busy = false;
  String? error;

  @override
  void dispose() {
    fullName.dispose();
    phone.dispose();
    super.dispose();
  }

  Future<void> save() async {
    if (!form.currentState!.validate()) return;
    if (widget.data.staleData) {
      setState(
        () => error = 'Reconnect to the server before updating your profile.',
      );
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await widget.data.updateProfile({
        'fullName': fullName.text.trim(),
        'phoneNumber': phone.text.trim().isEmpty ? null : phone.text.trim(),
        'preferredLanguage': language,
      });
      if (mounted) Navigator.pop(context, result);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Edit profile')),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Form(
          key: form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextFormField(
                controller: fullName,
                maxLength: 120,
                decoration: const InputDecoration(labelText: 'Full name'),
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Enter your name.'
                    : null,
              ),
              TextFormField(
                initialValue: '${widget.profile['email'] ?? ''}',
                readOnly: true,
                decoration: const InputDecoration(labelText: 'Email'),
              ),
              TextFormField(
                controller: phone,
                maxLength: 40,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(
                  labelText: 'Phone (optional)',
                ),
              ),
              DropdownButtonFormField<String>(
                initialValue: language,
                decoration: const InputDecoration(labelText: 'Language'),
                items: const [
                  DropdownMenuItem(value: 'en', child: Text('English')),
                  DropdownMenuItem(value: 'ur', child: Text('Urdu')),
                ],
                onChanged: (value) {
                  if (value != null) setState(() => language = value);
                },
              ),
              if (error != null)
                Text(
                  error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: busy ? null : save,
                child: busy
                    ? const CircularProgressIndicator()
                    : const Text('Save profile'),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class UserManagementScreen extends StatefulWidget {
  const UserManagementScreen({super.key, required this.data});
  final PlatformData data;

  @override
  State<UserManagementScreen> createState() => _UserManagementScreenState();
}

class _UserManagementScreenState extends State<UserManagementScreen> {
  late Future<List<Map<String, dynamic>>> users = widget.data.users();

  void refresh() => setState(() => users = widget.data.users());

  Future<void> createUser() async {
    final created = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => UserCreateScreen(data: widget.data)),
    );
    if (created == true) refresh();
  }

  Future<void> setStatus(Map<String, dynamic> user, bool isActive) async {
    try {
      await widget.data.setUserStatus('${user['uid']}', isActive);
      refresh();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('People & access'),
      actions: [
        IconButton(onPressed: refresh, icon: const Icon(Icons.refresh)),
        IconButton(
          onPressed: widget.data.staleData ? null : createUser,
          icon: const Icon(Icons.person_add),
        ),
      ],
    ),
    body: FutureBuilder<List<Map<String, dynamic>>>(
      future: users,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Center(child: Text('Could not load users: ${snapshot.error}'));
        }
        if (!snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.data!.isEmpty) {
          return const Center(child: Text('No application profiles found.'));
        }
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            for (final user in snapshot.data!)
              Card(
                child: ListTile(
                  title: Text('${user['fullName'] ?? ''}'),
                  subtitle: Text(
                    '${user['email'] ?? ''}\n${user['role'] ?? ''} · ${user['uid'] ?? ''}',
                  ),
                  isThreeLine: true,
                  trailing: Switch(
                    value: user['isActive'] == true,
                    onChanged: widget.data.staleData
                        ? null
                        : (value) => setStatus(user, value),
                  ),
                ),
              ),
          ],
        );
      },
    ),
    floatingActionButton: FloatingActionButton(
      onPressed: widget.data.staleData ? null : createUser,
      child: const Icon(Icons.person_add),
    ),
  );
}

class UserCreateScreen extends StatefulWidget {
  const UserCreateScreen({super.key, required this.data});
  final PlatformData data;

  @override
  State<UserCreateScreen> createState() => _UserCreateScreenState();
}

class _UserCreateScreenState extends State<UserCreateScreen> {
  final form = GlobalKey<FormState>();
  final fullName = TextEditingController();
  final email = TextEditingController();
  final phone = TextEditingController();
  String role = 'FarmOwner';
  bool busy = false;
  String? error;

  @override
  void dispose() {
    fullName.dispose();
    email.dispose();
    phone.dispose();
    super.dispose();
  }

  Future<void> save() async {
    if (!form.currentState!.validate()) return;
    if (widget.data.staleData) {
      setState(
        () => error = 'Reconnect to the server before creating accounts.',
      );
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.data.createUser({
        'fullName': fullName.text.trim(),
        'email': email.text.trim(),
        'phoneNumber': phone.text.trim().isEmpty ? null : phone.text.trim(),
        'role': role,
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Create account')),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Form(
          key: form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextFormField(
                controller: fullName,
                maxLength: 120,
                decoration: const InputDecoration(labelText: 'Full name'),
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Enter a name.'
                    : null,
              ),
              TextFormField(
                controller: email,
                maxLength: 254,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(labelText: 'Email'),
                validator: (value) => value == null || !value.contains('@')
                    ? 'Enter a valid email.'
                    : null,
              ),
              TextFormField(
                controller: phone,
                maxLength: 40,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(
                  labelText: 'Phone (optional)',
                ),
              ),
              DropdownButtonFormField<String>(
                initialValue: role,
                decoration: const InputDecoration(labelText: 'Role'),
                items: const [
                  DropdownMenuItem(
                    value: 'FarmOwner',
                    child: Text('Farm Owner'),
                  ),
                  DropdownMenuItem(
                    value: 'FarmManager',
                    child: Text('Farm Manager'),
                  ),
                ],
                onChanged: (value) {
                  if (value != null) setState(() => role = value);
                },
              ),
              const SizedBox(height: 8),
              const Text(
                'Users can use Forgot password to set their password.',
              ),
              if (error != null)
                Text(
                  error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: busy ? null : save,
                child: busy
                    ? const CircularProgressIndicator()
                    : const Text('Create account'),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class FarmDetails extends StatefulWidget {
  const FarmDetails({
    super.key,
    required this.auth,
    required this.data,
    required this.farm,
    required this.profile,
    required this.t,
  });
  final SmartAuth auth;
  final PlatformData data;
  final Map<String, dynamic> farm;
  final Map<String, dynamic>? profile;
  final String Function(String) t;

  @override
  State<FarmDetails> createState() => _FarmDetailsState();
}

class _FarmDetailsState extends State<FarmDetails> {
  late Future<List<Map<String, dynamic>>> sheds = widget.data.sheds(
    farmId: '${widget.farm['id']}',
  );
  late Future<List<Map<String, dynamic>>> batches = widget.data.batches(
    farmId: '${widget.farm['id']}',
  );
  late Future<List<Map<String, dynamic>>> managers = widget.data.farmManagers(
    '${widget.farm['id']}',
  );

  bool get canManage =>
      const ['SuperAdmin', 'FarmOwner'].contains(widget.profile?['role']);

  Future<void> refresh() async {
    setState(() {
      sheds = widget.data.sheds(farmId: '${widget.farm['id']}');
      batches = widget.data.batches(farmId: '${widget.farm['id']}');
      managers = widget.data.farmManagers('${widget.farm['id']}');
      activity = _recentActivity();
    });
    await Future.wait([sheds, batches, managers]);
  }

  late Future<List<Map<String, dynamic>>> activity = _recentActivity();

  Future<List<Map<String, dynamic>>> _recentActivity() async {
    final records = await Future.wait([sheds, batches, managers]);
    final entries = <Map<String, dynamic>>[];
    void add(dynamic time, String label) {
      final date = DateTime.tryParse(time?.toString() ?? '');
      if (date != null) entries.add({'date': date, 'label': label});
    }

    add(widget.farm['updatedAt'], 'Farm record: ${widget.farm['name']}');
    for (final shed in records[0]) {
      add(shed['updatedAt'], 'Shed ${shed['name']} (${shed['status']})');
    }
    for (final batch in records[1]) {
      add(
        batch['updatedAt'],
        'Batch ${batch['batchCode']} (${batch['status']})',
      );
    }
    for (final member in records[2]) {
      add(member['assignedAt'], 'Team assignment: ${member['fullName']}');
    }
    entries.sort(
      (a, b) => (b['date'] as DateTime).compareTo(a['date'] as DateTime),
    );
    return entries.take(10).toList();
  }

  Future<void> editFarm() async {
    final saved = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) =>
            FarmForm(data: widget.data, owners: const [], farm: widget.farm),
      ),
    );
    if (saved == true && mounted) Navigator.pop(context, true);
  }

  Future<void> archiveFarm() async {
    final shouldArchive = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Archive farm?'),
        content: const Text(
          'This also archives its sheds. Complete active batches first.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Archive'),
          ),
        ],
      ),
    );
    if (shouldArchive != true) return;
    try {
      await widget.data.archiveFarm('${widget.farm['id']}');
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> createShed() async {
    final farms = await widget.data.farms();
    if (!mounted) return;
    final saved = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) => ShedForm(
          data: widget.data,
          farms: farms,
          initialFarmId: '${widget.farm['id']}',
        ),
      ),
    );
    if (saved == true) await refresh();
  }

  Future<void> openShed(Map<String, dynamic> shed) async {
    try {
      final relatedBatches = await widget.data.batches(shedId: '${shed['id']}');
      final farms = await widget.data.farms();
      if (!mounted) return;
      await Navigator.push<bool>(
        context,
        MaterialPageRoute(
          builder: (_) => ShedDetails(
            data: widget.data,
            shed: shed,
            batches: relatedBatches,
            profile: widget.profile,
            farms: farms,
            t: widget.t,
          ),
        ),
      );
      await refresh();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text('${widget.farm['name'] ?? widget.t('farms')}'),
      actions: [
        if (canManage)
          IconButton(
            onPressed: widget.data.staleData ? null : editFarm,
            tooltip: 'Edit farm',
            icon: const Icon(Icons.edit_outlined),
          ),
        if (canManage)
          IconButton(
            onPressed: widget.data.staleData ? null : archiveFarm,
            tooltip: 'Archive farm',
            icon: const Icon(Icons.archive_outlined),
          ),
      ],
    ),
    body: RefreshIndicator(
      onRefresh: refresh,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('${widget.farm['location'] ?? ''}'),
          if ('${widget.farm['description'] ?? ''}'.isNotEmpty)
            Text('${widget.farm['description']}'),
          ExpansionTile(
            title: const Text('Recent farm activity'),
            children: [
              FutureBuilder<List<Map<String, dynamic>>>(
                future: activity,
                builder: (context, snapshot) {
                  if (snapshot.hasError)
                    return const Text('Could not load activity.');
                  if (!snapshot.hasData) return const LinearProgressIndicator();
                  if (snapshot.data!.isEmpty)
                    return const Text('No recorded activity yet.');
                  final locale = MaterialLocalizations.of(context);
                  return Column(
                    children: [
                      for (final entry in snapshot.data!)
                        ListTile(
                          title: Text(entry['label'] as String),
                          subtitle: Text(
                            locale.formatMediumDate(
                                  (entry['date'] as DateTime).toLocal(),
                                ) +
                                ' ' +
                                locale.formatTimeOfDay(
                                  TimeOfDay.fromDateTime(
                                    (entry['date'] as DateTime).toLocal(),
                                  ),
                                ),
                          ),
                        ),
                    ],
                  );
                },
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: Text(
                  widget.t('sheds'),
                  style: Theme.of(context).textTheme.titleLarge,
                ),
              ),
              if (canManage)
                IconButton(
                  onPressed: widget.data.staleData ? null : createShed,
                  icon: const Icon(Icons.add),
                  tooltip: 'Create shed',
                ),
            ],
          ),
          FutureBuilder<List<Map<String, dynamic>>>(
            future: sheds,
            builder: (context, snapshot) {
              if (snapshot.hasError) {
                return Text('Could not load sheds: ${snapshot.error}');
              }
              if (!snapshot.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              if (snapshot.data!.isEmpty) return Text(widget.t('emptySheds'));
              return Column(
                children: [
                  for (final shed in snapshot.data!)
                    Card(
                      child: ListTile(
                        title: Text('${shed['name'] ?? ''}'),
                        subtitle: Text(
                          '${widget.t('capacity')}: ${shed['capacity']} · ${shed['status']}',
                        ),
                        onTap: () => openShed(shed),
                      ),
                    ),
                ],
              );
            },
          ),
          const SizedBox(height: 12),
          Text('Batches', style: Theme.of(context).textTheme.titleLarge),
          FutureBuilder<List<Map<String, dynamic>>>(
            future: batches,
            builder: (context, snapshot) {
              if (snapshot.hasError) {
                return Text('Could not load batches: ${snapshot.error}');
              }
              if (!snapshot.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              if (snapshot.data!.isEmpty) return Text(widget.t('emptyBatches'));
              return Column(
                children: [
                  for (final batch in snapshot.data!)
                    Card(
                      child: ListTile(
                        title: Text('${batch['batchCode']}'),
                        subtitle: Text(
                          '${batch['breed']} · ${batch['initialBirdCount']} birds',
                        ),
                        trailing: Text('${batch['status']}'),
                      ),
                    ),
                ],
              );
            },
          ),
          const SizedBox(height: 12),
          Text('Farm team', style: Theme.of(context).textTheme.titleLarge),
          _TeamRoster(members: managers),
          const SizedBox(height: 12),
          Text('Farm owner', style: Theme.of(context).textTheme.labelLarge),
          SelectableText('${widget.farm['ownerId'] ?? ''}'),
        ],
      ),
    ),
  );
}

class _TeamRoster extends StatelessWidget {
  const _TeamRoster({super.key, required this.members, this.onRemove});
  final Future<List<Map<String, dynamic>>> members;
  final ValueChanged<String>? onRemove;

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Map<String, dynamic>>>(
            future: members,
            builder: (context, snapshot) {
              if (snapshot.hasError) {
                return Text('Could not load team: ${snapshot.error}');
              }
              if (!snapshot.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              if (snapshot.data!.isEmpty) {
                return const Text('No team members assigned.');
              }
              return Column(
                children: [
                  for (final manager in snapshot.data!)
                    Card(
                      child: ListTile(
                        title: Text(
                          '${manager['fullName']} · ${manager['role'] ?? 'FarmManager'}',
                        ),
                        subtitle: Text(
                          '${manager['email']}\n${manager['phoneNumber'] ?? ''}',
                        ),
                        isThreeLine: true,
                        trailing: onRemove != null
                            ? IconButton(
                                onPressed: () => onRemove!(
                                        '${manager['managerUid']}',
                                      ),
                                icon: const Icon(Icons.person_remove_outlined),
                              )
                            : null,
                      ),
                    ),
                ],
              );
            },
          );
}

class _TeamWorkspace extends StatefulWidget {
  const _TeamWorkspace({required this.auth, required this.data, required this.farms, required this.isAdmin});
  final SmartAuth auth;
  final PlatformData data;
  final List<Map<String, dynamic>> farms;
  final bool isAdmin;

  @override
  State<_TeamWorkspace> createState() => _TeamWorkspaceState();
}

class _TeamWorkspaceState extends State<_TeamWorkspace> {
  String? selectedFarmId;
  Future<List<Map<String, dynamic>>>? members;
  void selectFarm(String? farmId) {
    setState(() {
      selectedFarmId = farmId;
      members = farmId == null ? null : widget.data.farmManagers(farmId);
    });
  }
  Future<void> refresh() async {
    if (mounted && selectedFarmId != null) selectFarm(selectedFarmId);
  }

  Future<void> addTeamMember() async {
    final farmId = selectedFarmId!;
    final result = await showDialog<_TeamMemberInput>(
      context: context,
      builder: (context) => const _TeamMemberDialog(),
    );
    if (result == null) return;
    try {
      final inviteId = await widget.data.createTeamInvite(farmId, {
        'fullName': result.fullName,
        'email': result.email,
        'phoneNumber': result.phoneNumber,
        'role': result.role,
      });
      try {
        await widget.auth.createTeamMemberToken(result.email, result.fullName);
        await widget.data.createTeamMember(farmId, {
          'inviteId': inviteId,
          'fullName': result.fullName,
          'email': result.email,
          'phoneNumber': result.phoneNumber,
          'role': result.role,
        });
      } finally {
        await widget.auth.completeTeamMemberProvisioning();
      }
      await refresh();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Team member added. They must change the initial password after sign-in.',
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> assignManager() async {
    final farmId = selectedFarmId!;
    final uid = await showDialog<String>(
      context: context,
      builder: (context) => const _ManagerUidDialog(),
    );
    if (uid == null || uid.trim().isEmpty) return;
    try {
      await widget.data.assignManager(farmId, uid.trim());
      await refresh();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> removeManager(String uid) async {
    final farmId = selectedFarmId!;
    final yes = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Remove team member?'),
        content: const Text('They will no longer have access to this farm.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Remove'),
          ),
        ],
      ),
    );
    if (yes != true) return;
    try {
      await widget.data.removeManager(farmId, uid);
      await refresh();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final canEdit = !widget.data.staleData && widget.farms.any(
      (f) => f['id'] == selectedFarmId && f['isActive'] == true);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('Team', style: Theme.of(context).textTheme.headlineSmall),
      if (widget.farms.isEmpty) const Text('Add a farm before adding team members.')
      else DropdownButtonFormField<String>(
        decoration: const InputDecoration(labelText: 'Assign to farm'),
        isExpanded: true,
        initialValue: selectedFarmId,
        items: [for (final farm in widget.farms) DropdownMenuItem<String>(
          value: '${farm['id']}', child: Text("${farm['name']} · ${farm['location'] ?? ''}", overflow: TextOverflow.ellipsis))],
        onChanged: selectFarm,
      ),
      if (members != null) ...[
        if (canEdit) FilledButton.icon(onPressed: addTeamMember, icon: const Icon(Icons.person_add_alt), label: const Text('Add team member')),
        if (canEdit && widget.isAdmin) TextButton(onPressed: assignManager, child: const Text('Assign existing manager')),
        _TeamRoster(key: ValueKey(selectedFarmId), members: members!, onRemove: canEdit ? removeManager : null),
      ],
    ]);
  }
}

class _TeamMemberInput {
  const _TeamMemberInput(
    this.fullName,
    this.email,
    this.phoneNumber,
    this.role,
  );
  final String fullName;
  final String email;
  final String phoneNumber;
  final String role;
}

class _TeamMemberDialog extends StatefulWidget {
  const _TeamMemberDialog();

  @override
  State<_TeamMemberDialog> createState() => _TeamMemberDialogState();
}

class _TeamMemberDialogState extends State<_TeamMemberDialog> {
  final form = GlobalKey<FormState>();
  final fullName = TextEditingController();
  final email = TextEditingController();
  final phone = TextEditingController();
  String role = 'FarmManager';

  @override
  void dispose() {
    fullName.dispose();
    email.dispose();
    phone.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Add a team member'),
    content: Form(
      key: form,
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextFormField(
              controller: fullName,
              maxLength: 120,
              decoration: const InputDecoration(labelText: 'Full name'),
              validator: (value) => value == null || value.trim().isEmpty
                  ? 'Enter a name.'
                  : null,
            ),
            TextFormField(
              controller: email,
              maxLength: 254,
              keyboardType: TextInputType.emailAddress,
              decoration: const InputDecoration(labelText: 'Email'),
              validator: (value) => value == null || !value.contains('@')
                  ? 'Enter a valid email.'
                  : null,
            ),
            TextFormField(
              controller: phone,
              maxLength: 16,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(
                labelText: 'Phone (+923001234567)',
              ),
              validator: (value) =>
                  value == null ||
                      !RegExp(r'^\+[1-9]\d{7,14}$').hasMatch(value.trim())
                  ? 'Use international phone format.'
                  : null,
            ),
            DropdownButtonFormField<String>(
              initialValue: role,
              decoration: const InputDecoration(labelText: 'Team role'),
              items: const [
                DropdownMenuItem(
                  value: 'FarmManager',
                  child: Text('Farm Manager'),
                ),
                DropdownMenuItem(value: 'FarmStaff', child: Text('Farm Staff')),
              ],
              onChanged: (value) {
                if (value != null) setState(() => role = value);
              },
            ),
            const SizedBox(height: 8),
            const Text(
              'Farm Staff can view records. Farm Managers can manage batches.',
            ),
            const Text(
              'The account starts with password farm1234 and must change it after signing in.',
            ),
          ],
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: () {
          if (!form.currentState!.validate()) return;
          Navigator.pop(
            context,
            _TeamMemberInput(
              fullName.text.trim(),
              email.text.trim(),
              phone.text.trim(),
              role,
            ),
          );
        },
        child: const Text('Create team account'),
      ),
    ],
  );
}

class _ManagerUidDialog extends StatefulWidget {
  const _ManagerUidDialog();

  @override
  State<_ManagerUidDialog> createState() => _ManagerUidDialogState();
}

class _ManagerUidDialogState extends State<_ManagerUidDialog> {
  final uid = TextEditingController();

  @override
  void dispose() {
    uid.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Assign existing manager'),
    content: TextField(
      controller: uid,
      maxLength: 128,
      decoration: const InputDecoration(labelText: 'Farm Manager UID'),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: () => Navigator.pop(context, uid.text.trim()),
        child: const Text('Assign'),
      ),
    ],
  );
}

class ShedDetails extends StatelessWidget {
  const ShedDetails({
    super.key,
    required this.data,
    required this.shed,
    required this.batches,
    required this.profile,
    required this.farms,
    required this.t,
  });
  final PlatformData data;
  final Map<String, dynamic> shed;
  final List<Map<String, dynamic>> batches;
  final Map<String, dynamic>? profile;
  final List<Map<String, dynamic>> farms;
  final String Function(String) t;

  @override
  Widget build(BuildContext context) {
    final related = batches
        .where((batch) => batch['shedId'] == shed['id'])
        .toList();
    final canManage = const [
      'SuperAdmin',
      'FarmOwner',
    ].contains(profile?['role']);
    return Scaffold(
      appBar: AppBar(
        title: Text('${shed['name']}'),
        actions: [
          if (canManage && shed['status'] == 'Active')
            IconButton(
              tooltip: 'Edit shed',
              icon: const Icon(Icons.edit_outlined),
              onPressed: data.staleData
                  ? null
                  : () async {
                      final saved = await Navigator.push<bool>(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              ShedForm(data: data, farms: farms, shed: shed),
                        ),
                      );
                      if (saved == true && context.mounted) {
                        Navigator.pop(context, true);
                      }
                    },
            ),
          if (canManage && shed['status'] == 'Active')
            IconButton(
              tooltip: 'Archive shed',
              icon: const Icon(Icons.archive_outlined),
              onPressed: data.staleData
                  ? null
                  : () async {
                      final yes = await showDialog<bool>(
                        context: context,
                        builder: (dialogContext) => AlertDialog(
                          title: const Text('Archive shed?'),
                          content: const Text(
                            'Complete its active batch before archiving.',
                          ),
                          actions: [
                            TextButton(
                              onPressed: () =>
                                  Navigator.pop(dialogContext, false),
                              child: const Text('Cancel'),
                            ),
                            FilledButton(
                              onPressed: () =>
                                  Navigator.pop(dialogContext, true),
                              child: const Text('Archive'),
                            ),
                          ],
                        ),
                      );
                      if (yes != true) return;
                      try {
                        await data.archiveShed('${shed['id']}');
                        if (context.mounted) Navigator.pop(context, true);
                      } catch (e) {
                        if (context.mounted) {
                          ScaffoldMessenger.of(
                            context,
                          ).showSnackBar(SnackBar(content: Text(e.toString())));
                        }
                      }
                    },
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('${t('capacity')}: ${shed['capacity']}'),
          const SizedBox(height: 12),
          Text(t('batches'), style: Theme.of(context).textTheme.titleLarge),
          if (related.isEmpty) Text(t('emptyBatches')),
          for (final batch in related)
            Card(
              child: ListTile(
                title: Text('${batch['batchCode']}'),
                subtitle: Text('${batch['breed']} ? ${batch['status']}'),
              ),
            ),
        ],
      ),
    );
  }
}

class BatchForm extends StatefulWidget {
  const BatchForm({
    super.key,
    required this.data,
    required this.sheds,
    required this.t,
    this.batch,
  });
  final PlatformData data;
  final List<Map<String, dynamic>> sheds;
  final String Function(String) t;
  final Map<String, dynamic>? batch;
  @override
  State<BatchForm> createState() => _BatchFormState();
}

class _BatchFormState extends State<BatchForm> {
  final form = GlobalKey<FormState>();
  late final code = TextEditingController(
    text: '${widget.batch?['batchCode'] ?? ''}',
  );
  late final birds = TextEditingController(
    text: '${widget.batch?['initialBirdCount'] ?? ''}',
  );
  String? shedId, breed;
  DateTime? date;
  bool busy = false;
  String? error;
  @override
  void initState() {
    super.initState();
    final currentShed = '${widget.batch?['shedId'] ?? ''}';
    shedId = currentShed.isEmpty ? null : currentShed;
    breed = '${widget.batch?['breed'] ?? 'Ross'}';
    final placement = widget.batch?['placementDate'];
    if (placement is String) date = DateTime.tryParse(placement);
  }

  @override
  void dispose() {
    code.dispose();
    birds.dispose();
    super.dispose();
  }

  Future<void> save() async {
    if (!form.currentState!.validate()) return;
    if (widget.data.staleData) {
      setState(
        () => error = 'Reconnect to the server before changing batches.',
      );
      return;
    }
    if (date == null) {
      setState(() => error = 'Choose a placement date.');
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final input = <String, dynamic>{
        'shedId': shedId,
        'batchCode': code.text.trim(),
        'breed': breed,
        'placementDate': date!.toIso8601String().substring(0, 10),
        'initialBirdCount': int.parse(birds.text),
      };
      if (widget.batch == null) {
        await widget.data.createBatch(input);
      } else {
        await widget.data.updateBatch('${widget.batch!['id']}', input);
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final currentShed = '${widget.batch?['shedId'] ?? ''}';
    final available = [...widget.sheds];
    if (currentShed.isNotEmpty &&
        !available.any((item) => item['id'] == currentShed)) {
      available.add({'id': currentShed, 'name': currentShed});
    }
    return Scaffold(
      appBar: AppBar(
        title: Text(
          widget.batch == null ? widget.t('createBatch') : 'Edit batch',
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          if (error != null)
            Text(error!, style: const TextStyle(color: Colors.red)),
          Form(
            key: form,
            child: Column(
              children: [
                DropdownButtonFormField<String>(
                  value: shedId,
                  decoration: const InputDecoration(labelText: 'Shed'),
                  items: available
                      .map(
                        (item) => DropdownMenuItem(
                          value: '${item['id']}',
                          child: Text('${item['name']}'),
                        ),
                      )
                      .toList(),
                  onChanged: widget.batch == null
                      ? (value) => setState(() => shedId = value)
                      : null,
                  validator: (value) => value == null ? 'Select a shed.' : null,
                ),
                TextFormField(
                  controller: code,
                  decoration: InputDecoration(labelText: widget.t('batchCode')),
                  validator: (value) => value == null || value.trim().isEmpty
                      ? 'Enter a batch code.'
                      : null,
                ),
                DropdownButtonFormField<String>(
                  value: breed,
                  decoration: InputDecoration(labelText: widget.t('breed')),
                  items: const ['Ross', 'Cobb', 'Other']
                      .map(
                        (value) =>
                            DropdownMenuItem(value: value, child: Text(value)),
                      )
                      .toList(),
                  onChanged: (value) => setState(() => breed = value),
                ),
                TextFormField(
                  controller: birds,
                  decoration: InputDecoration(labelText: widget.t('birds')),
                  keyboardType: TextInputType.number,
                  validator: (value) {
                    final count = int.tryParse(value ?? '');
                    return count == null || count < 1
                        ? 'Enter a positive bird count.'
                        : null;
                  },
                ),
                ListTile(
                  title: Text(
                    date == null
                        ? widget.t('placement')
                        : date!.toIso8601String().substring(0, 10),
                  ),
                  trailing: const Icon(Icons.calendar_today),
                  onTap: () async {
                    final selected = await showDatePicker(
                      context: context,
                      firstDate: DateTime(2000),
                      lastDate: DateTime.now(),
                      initialDate: date ?? DateTime.now(),
                    );
                    if (selected != null) setState(() => date = selected);
                  },
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: busy || widget.data.staleData ? null : save,
                  child: busy
                      ? const CircularProgressIndicator()
                      : const Text('Save'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class BatchDetails extends StatelessWidget {
  const BatchDetails({
    super.key,
    required this.data,
    required this.batch,
    required this.t,
    required this.profile,
  });
  final PlatformData data;
  final Map<String, dynamic> batch;
  final String Function(String) t;
  final Map<String, dynamic>? profile;

  @override
  Widget build(BuildContext context) {
    final placement = DateTime.tryParse('${batch['placementDate']}');
    final age = placement == null
        ? 0
        : DateTime.now().difference(placement).inDays;
    return Scaffold(
      appBar: AppBar(title: Text('${batch['batchCode']}')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text('${batch['breed']} ? $age days'),
          Text('${t('birds')}: ${batch['initialBirdCount']}'),
          Text('${t('status')}: ${batch['status']}'),
          if (batch['status'] == 'Active' &&
              profile?['role'] != 'FarmStaff') ...[
            FilledButton.tonal(
              onPressed: data.staleData
                  ? null
                  : () async {
                      final sheds = await data.sheds();
                      if (!context.mounted) return;
                      await Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => BatchForm(
                            data: data,
                            sheds: sheds,
                            t: t,
                            batch: batch,
                          ),
                        ),
                      );
                    },
              child: const Text('Edit batch'),
            ),
            FilledButton(
              onPressed: data.staleData
                  ? null
                  : () async {
                      final yes = await showDialog<bool>(
                        context: context,
                        builder: (dialogContext) => AlertDialog(
                          title: Text(t('complete')),
                          content: const Text(
                            'Completion date will be set to today.',
                          ),
                          actions: [
                            TextButton(
                              onPressed: () =>
                                  Navigator.pop(dialogContext, false),
                              child: const Text('Cancel'),
                            ),
                            FilledButton(
                              onPressed: () =>
                                  Navigator.pop(dialogContext, true),
                              child: Text(t('complete')),
                            ),
                          ],
                        ),
                      );
                      if (yes == true) {
                        try {
                          await data.completeBatch('${batch['id']}');
                          if (context.mounted) Navigator.pop(context, true);
                        } catch (e) {
                          if (context.mounted)
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(content: Text(e.toString())),
                            );
                        }
                      }
                    },
              child: Text(t('complete')),
            ),
          ],
        ],
      ),
    );
  }
}
