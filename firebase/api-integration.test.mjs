import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const projectId = 'demo-smartpoultry';
const apiPort = 5081;
const apiBase = `http://127.0.0.1:${apiPort}`;
const authBase = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const firestoreBase = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`;
const here = path.dirname(fileURLToPath(import.meta.url));
const apiDll = path.resolve(here, '..', 'backend', 'SmartPoultry.Api', 'bin', 'Debug', 'net10.0', 'SmartPoultry.Api.dll');
let api;
let apiOutput = '';

function check(condition, message) {
  assert.ok(condition, message);
  process.stdout.write(`PASS ${message}\n`);
}

async function jsonRequest(url, { method = 'GET', token, body } = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  return { status: response.status, data };
}

async function createFirebaseUser(label) {
  const response = await jsonRequest(`${authBase}/accounts:signUp?key=fake-api-key`, {
    method: 'POST',
    body: { email: `${label}@example.test`, password: 'farm1234', returnSecureToken: true },
  });
  assert.equal(response.status, 200, `Firebase Auth emulator account creation failed: ${JSON.stringify(response.data)}`);
  return { uid: response.data.localId, email: response.data.email, token: response.data.idToken };
}

async function waitForApi() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (api.exitCode !== null) throw new Error(`API exited early. ${apiOutput}`);
    try {
      const response = await fetch(`${apiBase}/health`);
      if (response.ok) return;
    } catch { /* Wait for Kestrel to bind. */ }
    await delay(300);
  }
  throw new Error(`API did not start within 30 seconds. ${apiOutput}`);
}

async function expectStatus(result, status, message) {
  assert.equal(result.status, status, `${message}; got ${result.status}: ${JSON.stringify(result.data)}`);
  process.stdout.write(`PASS ${message}\n`);
  return result.data;
}

try {
  api = spawn('dotnet', [apiDll, '--urls', apiBase], {
    cwd: path.dirname(apiDll),
    windowsHide: true,
    env: {
      ...process.env,
      ASPNETCORE_ENVIRONMENT: 'Development',
      FIREBASE_PROJECT_ID: projectId,
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      GCLOUD_PROJECT: projectId,
      Logging__EventLog__LogLevel__Default: 'None',
    },
  });
  api.stdout.on('data', chunk => { apiOutput += chunk.toString(); });
  api.stderr.on('data', chunk => { apiOutput += chunk.toString(); });
  await waitForApi();
  process.stdout.write('PASS API started against Firebase emulators\n');

  await expectStatus(await jsonRequest(`${apiBase}/api/v1/auth/me`, { token: 'not-a-valid-token' }), 401, 'invalid Firebase tokens are rejected');

  const owner1 = await createFirebaseUser(`owner-${Date.now()}-a`);
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/onboarding/owner`, {
    method: 'POST', token: owner1.token, body: { fullName: 'Owner One' },
  }), 201, 'owner registers with profile details only');
  const empty1 = await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms`, { token: owner1.token }), 200, 'new account can list farms');
  check(empty1.totalCount === 0, 'signup creates no farm');
  const owner1Farm = await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms`, {
    method: 'POST', token: owner1.token, body: { farm: { name: 'North Farm', location: 'Lahore' } },
  }), 201, 'owner creates a farm from their account');
  const owner1Me = await expectStatus(await jsonRequest(`${apiBase}/api/v1/auth/me`, { token: owner1.token }), 200, 'new owner can sign in through the API');
  check(owner1Me.role === 'FarmOwner', 'owner role is stored on the server profile');

  const owner2 = await createFirebaseUser(`owner-${Date.now()}-b`);
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/onboarding/owner`, {
    method: 'POST', token: owner2.token, body: { fullName: 'Owner Two' },
  }), 201, 'owner registers with profile details only');
  const empty2 = await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms`, { token: owner2.token }), 200, 'new account can list farms');
  check(empty2.totalCount === 0, 'signup creates no farm');
  const owner2Farm = await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms`, {
    method: 'POST', token: owner2.token, body: { farm: { name: 'South Farm', location: 'Multan' } },
  }), 201, 'owner creates a farm from their account');
  const otherLocation = await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms`, {
    method: 'POST', token: owner1.token, body: { farm: { name: 'Hill Farm', location: 'Murree' } },
  }), 201, 'owner adds a second location');
  check(otherLocation.id !== owner1Farm.id && otherLocation.ownerId === owner1.uid, 'second farm belongs to the same owner');
  const crossFarm = await jsonRequest(`${apiBase}/api/v1/farms/${owner1Farm.id}`, { token: owner2.token });
  await expectStatus(crossFarm, 403, 'an owner cannot read another owner’s farm');
  const owner2Farms = await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms?page=1&pageSize=20`, { token: owner2.token }), 200, 'owner farm list loads');
  check(owner2Farms.items.length === 1 && owner2Farms.items[0].id === owner2Farm.id, 'owner list is scoped to the signed-in owner');

  const shed = await expectStatus(await jsonRequest(`${apiBase}/api/v1/sheds`, {
    method: 'POST', token: owner1.token,
    body: { farmId: owner1Farm.id, name: 'Shed A', capacity: 500, status: 'Active' },
  }), 201, 'owner can create a shed');

  const manager = await createFirebaseUser(`manager-${Date.now()}`);
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms/${owner1Farm.id}/team`, {
    method: 'POST', token: owner1.token,
    body: { fullName: 'Farm Manager', email: manager.email, phoneNumber: '+923001234501', role: 'FarmManager', idToken: manager.token },
  }), 201, 'owner can create a Farm Manager team account');
  const memberList = await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms/${owner1Farm.id}/managers`, { token: owner1.token }), 200, 'owner can view team members');
  check(memberList.some(member => member.managerUid === manager.uid && member.role === 'FarmManager'), 'team list includes each member role');
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms/${owner1Farm.id}`, { token: manager.token }), 200, 'assigned manager can open the farm');
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms/${owner2Farm.id}`, { token: manager.token }), 403, 'manager cannot open an unassigned farm');

  const staff = await createFirebaseUser(`staff-${Date.now()}`);
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms/${owner1Farm.id}/team`, {
    method: 'POST', token: owner1.token,
    body: { fullName: 'Farm Staff', email: staff.email, phoneNumber: '+923001234502', role: 'FarmStaff', idToken: staff.token },
  }), 201, 'owner can create a Farm Staff team account');
  const staffMe = await expectStatus(await jsonRequest(`${apiBase}/api/v1/auth/me`, { token: staff.token }), 200, 'staff member can sign in from another device');
  check(staffMe.role === 'FarmStaff', 'Farm Staff role is persisted');
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms/${owner1Farm.id}`, { token: staff.token }), 200, 'assigned staff can view the farm');
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/sheds`, {
    method: 'POST', token: staff.token,
    body: { farmId: owner1Farm.id, name: 'Unauthorized Shed', capacity: 10, status: 'Active' },
  }), 403, 'Farm Staff cannot create sheds');

  const secondShed = await expectStatus(await jsonRequest(`${apiBase}/api/v1/sheds`, {
    method: 'POST', token: owner1.token,
    body: { farmId: owner1Farm.id, name: 'Shed B', capacity: 300, status: 'Active' },
  }), 201, 'owner can create a second shed');
  const newBatch = (shedId, batchCode) => ({
    shedId, batchCode, breed: 'Ross', placementDate: new Date().toISOString().slice(0, 10), initialBirdCount: 250,
  });
  const staffBatch = await jsonRequest(`${apiBase}/api/v1/batches`, { method: 'POST', token: staff.token, body: newBatch(secondShed.id, 'DENIED') });
  await expectStatus(staffBatch, 403, 'Farm Staff cannot create batches');

  const raced = await Promise.all([
    jsonRequest(`${apiBase}/api/v1/batches`, { method: 'POST', token: manager.token, body: newBatch(secondShed.id, 'RACE-A') }),
    jsonRequest(`${apiBase}/api/v1/batches`, { method: 'POST', token: manager.token, body: newBatch(secondShed.id, 'RACE-B') }),
  ]);
  const statuses = raced.map(result => result.status).sort((a, b) => a - b);
  check(statuses[0] === 201 && statuses[1] === 409, 'concurrent active-batch creation permits exactly one active batch');
  const activeBatch = raced.find(result => result.status === 201).data;
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/batches/${activeBatch.id}`, { token: staff.token, method: 'PUT', body: newBatch(secondShed.id, 'EDIT-DENIED') }), 403, 'Farm Staff cannot edit batches');
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/batches/${activeBatch.id}/complete`, { token: staff.token, method: 'POST' }), 403, 'Farm Staff cannot complete batches');
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/sheds/${secondShed.id}/archive`, { token: owner1.token, method: 'POST' }), 409, 'shed archive is blocked while an active batch exists');
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/batches/${activeBatch.id}/complete`, { token: manager.token, method: 'POST' }), 200, 'Farm Manager can complete a batch');
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/sheds/${secondShed.id}/archive`, { token: owner1.token, method: 'POST' }), 204, 'owner can archive a shed after batch completion');
  await expectStatus(await jsonRequest(`${apiBase}/api/v1/farms/${owner1Farm.id}/archive`, { token: owner1.token, method: 'POST' }), 204, 'owner can archive the farm after its active batches are complete');

  process.stdout.write('API integration checks passed.\n');
} catch (error) {
  process.stderr.write(`${error.stack ?? error}\n${apiOutput}\n`);
  process.exitCode = 1;
} finally {
  if (api && api.exitCode === null) {
    api.kill();
    await Promise.race([new Promise(resolve => api.once('exit', resolve)), delay(3000)]);
    if (api.exitCode === null) api.kill('SIGKILL');
  }
}
