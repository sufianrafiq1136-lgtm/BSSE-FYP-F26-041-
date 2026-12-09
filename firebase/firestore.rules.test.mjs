import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-smartpoultry',
    firestore: { rules: await readFile(new URL('./firestore.rules', import.meta.url), 'utf8') },
  });
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const timestamp = new Date();
    const profiles = [
      ['owner-a', 'a@example.test', 'FarmOwner'],
      ['owner-b', 'b@example.test', 'FarmOwner'],
      ['manager-a', 'manager@example.test', 'FarmManager'],
      ['staff-a', 'staff@example.test', 'FarmStaff'],
      ['super-a', 'super@example.test', 'SuperAdmin'],
    ];
    for (const [uid, email, role] of profiles) {
      await setDoc(doc(db, 'users', uid), {
        uid, email, fullName: uid, phoneNumber: '', role, preferredLanguage: 'en',
        isActive: true, createdAt: timestamp, updatedAt: timestamp,
        ...(uid === 'owner-a' ? { farmId: 'farm-a' } : {}),
        ...(uid === 'staff-a' ? { farmId: 'farm-a', teamInviteId: 'old-invite' } : {}),
      });
    }
    for (const [farmId, ownerId] of [['farm-a', 'owner-a'], ['farm-b', 'owner-b']]) {
      await setDoc(doc(db, 'farms', farmId), {
        id: farmId, name: farmId, location: 'Test', ownerId, description: '',
        isActive: true, createdAt: timestamp, updatedAt: timestamp,
      });
    }
    await setDoc(doc(db, 'farmManagerAssignments', 'farm-a_manager-a'), {
      id: 'farm-a_manager-a', farmId: 'farm-a', managerUid: 'manager-a',
      assignedBy: 'owner-a', assignedAt: timestamp, isActive: true,
    });
    await setDoc(doc(db, 'farmManagerAssignments', 'farm-a_staff-a'), {
      id: 'farm-a_staff-a', farmId: 'farm-a', managerUid: 'staff-a',
      assignedBy: 'owner-a', assignedAt: timestamp, isActive: true,
    });
    for (const [id, farmId] of [['shed-a', 'farm-a'], ['shed-b', 'farm-b']]) {
      await setDoc(doc(db, 'sheds', id), {
        id, farmId, name: id, capacity: 500, shedType: 'EC Broiler',
        status: 'Active', createdAt: timestamp, updatedAt: timestamp,
      });
    }
  });
});
after(async () => env?.cleanup());

test('owners and assigned team members can read only their farm data', async () => {
  const owner = env.authenticatedContext('owner-a', { email: 'a@example.test' }).firestore();
  const manager = env.authenticatedContext('manager-a', { email: 'manager@example.test' }).firestore();
  const staff = env.authenticatedContext('staff-a', { email: 'staff@example.test' }).firestore();
  const ownerFarms = query(collection(owner, 'farms'), where('ownerId', '==', 'owner-a'));
  await assertSucceeds(getDocs(ownerFarms));
  await assertSucceeds(getDoc(doc(manager, 'farms/farm-a')));
  await assertSucceeds(getDoc(doc(staff, 'farms/farm-a')));
  await assertFails(getDoc(doc(owner, 'farms/farm-b')));
  await assertFails(getDoc(doc(manager, 'farms/farm-b')));
  await assertSucceeds(getDocs(query(collection(manager, 'farmManagerAssignments'), where('managerUid', '==', 'manager-a'), where('isActive', '==', true))));
  await assertSucceeds(getDocs(query(collection(owner, 'sheds'), where('farmId', '==', 'farm-a'))));
});

test('owners can create sheds, but managers and staff cannot', async () => {
  const owner = env.authenticatedContext('owner-a', { email: 'a@example.test' }).firestore();
  const manager = env.authenticatedContext('manager-a', { email: 'manager@example.test' }).firestore();
  const staff = env.authenticatedContext('staff-a', { email: 'staff@example.test' }).firestore();
  const shed = { id: 'new-shed', farmId: 'farm-a', name: 'New shed', capacity: 250, shedType: 'EC Broiler', status: 'Active', createdAt: new Date(), updatedAt: new Date() };
  await assertSucceeds(setDoc(doc(owner, 'sheds/new-shed'), shed));
  await assertFails(setDoc(doc(manager, 'sheds/manager-shed'), { ...shed, id: 'manager-shed' }));
  await assertFails(setDoc(doc(staff, 'sheds/staff-shed'), { ...shed, id: 'staff-shed' }));
});

test('owner signs up first and adds multiple farms later', async () => {
  const owner = env.authenticatedContext('new-owner', { email: 'new-owner@example.test' }).firestore();
  await assertSucceeds(setDoc(doc(owner, 'users/new-owner'), {
    uid: 'new-owner', fullName: 'New Owner', email: 'new-owner@example.test', phoneNumber: '',
    role: 'FarmOwner', preferredLanguage: 'en', isActive: true,
    mustChangePassword: false, createdAt: new Date(), updatedAt: new Date(),
  }));
  for (const [id, location] of [['new-farm', 'Lahore'], ['another-farm', 'Multan']]) {
    await assertSucceeds(setDoc(doc(owner, 'farms', id), {
      id, name: 'Test Farm', location, ownerId: 'new-owner', description: '',
      isActive: true, createdAt: new Date(), updatedAt: new Date(),
    }));
  }
  await assertFails(getDoc(doc(owner, 'farms/farm-b')));
});

test('team invitation can only be claimed by matching email and creates role assignment atomically', async () => {
  const owner = env.authenticatedContext('owner-a', { email: 'a@example.test' }).firestore();
  await assertSucceeds(setDoc(doc(owner, 'teamInvites/invite-1'), {
    farmId: 'farm-a', email: 'new-staff@example.test', fullName: 'New Staff',
    phoneNumber: '+923001234567', role: 'FarmStaff', ownerUid: 'owner-a', createdAt: new Date(),
  }));
  const staff = env.authenticatedContext('new-staff', { email: 'new-staff@example.test' }).firestore();
  const invite = await assertSucceeds(getDoc(doc(staff, 'teamInvites/invite-1')));
  if (!invite.exists()) throw new Error('Expected team invitation');
  const batch = writeBatch(staff);
  batch.set(doc(staff, 'users/new-staff'), {
    uid: 'new-staff', farmId: 'farm-a', fullName: 'New Staff', email: 'new-staff@example.test',
    phoneNumber: '+923001234567', role: 'FarmStaff', preferredLanguage: 'en', isActive: true,
    mustChangePassword: true, teamInviteId: 'invite-1', createdAt: new Date(), updatedAt: new Date(),
  });
  batch.set(doc(staff, 'farmManagerAssignments/farm-a_new-staff'), {
    id: 'farm-a_new-staff', farmId: 'farm-a', managerUid: 'new-staff',
    fullName: 'New Staff', email: 'new-staff@example.test', phoneNumber: '+923001234567', role: 'FarmStaff',
    assignedBy: 'owner-a', assignedAt: new Date(), isActive: true,
  });
  batch.set(doc(staff, 'uniquePhoneNumbers/+923001234567'), {
    uid: 'new-staff', phoneNumber: '+923001234567', createdAt: new Date(),
  });
  batch.delete(doc(staff, 'teamInvites/invite-1'));
  await assertSucceeds(batch.commit());
  await assertSucceeds(getDoc(doc(staff, 'farms/farm-a')));
  await assertFails(getDoc(doc(staff, 'farms/farm-b')));
});

test('a team member cannot claim another email invitation or elevate their role', async () => {
  const owner = env.authenticatedContext('owner-a', { email: 'a@example.test' }).firestore();
  await assertSucceeds(setDoc(doc(owner, 'teamInvites/invite-other'), {
    farmId: 'farm-a', email: 'somebody-else@example.test', fullName: 'Somebody',
    phoneNumber: '+923001234568', role: 'FarmManager', ownerUid: 'owner-a', createdAt: new Date(),
  }));
  const attacker = env.authenticatedContext('attacker', { email: 'attacker@example.test' }).firestore();
  await assertFails(getDoc(doc(attacker, 'teamInvites/invite-other')));
  await assertFails(updateDoc(doc(attacker, 'users/attacker'), { role: 'SuperAdmin' }));
});

test('only owners and managers can create batches and the active-batch guard is atomic', async () => {
  const manager = env.authenticatedContext('manager-a', { email: 'manager@example.test' }).firestore();
  const staff = env.authenticatedContext('staff-a', { email: 'staff@example.test' }).firestore();
  const batchData = {
    id: 'batch-1', shedId: 'shed-a', batchCode: 'B-1', breed: 'Ross',
    placementDate: '2026-12-01', initialBirdCount: 100, status: 'Active', completionDate: '',
    createdAt: new Date(), updatedAt: new Date(),
  };
  const createBatch = writeBatch(manager);
  createBatch.set(doc(manager, 'batches/batch-1'), batchData);
  createBatch.set(doc(manager, 'activeBatches/shed-a'), { batchId: 'batch-1', createdAt: new Date() });
  await assertSucceeds(createBatch.commit());
  await assertFails(setDoc(doc(staff, 'batches/staff-batch'), { ...batchData, id: 'staff-batch' }));
  const duplicate = writeBatch(manager);
  duplicate.set(doc(manager, 'batches/batch-2'), { ...batchData, id: 'batch-2' });
  duplicate.set(doc(manager, 'activeBatches/shed-a'), { batchId: 'batch-2', createdAt: new Date() });
  await assertFails(duplicate.commit());
  const complete = writeBatch(manager);
  complete.update(doc(manager, 'batches/batch-1'), { status: 'Completed', completionDate: '2026-12-04', updatedAt: new Date() });
  complete.delete(doc(manager, 'activeBatches/shed-a'));
  await assertSucceeds(complete.commit());
});

test('Super Admin can provision regular users but cannot create another Super Admin', async () => {
  const admin = env.authenticatedContext('super-a', { email: 'super@example.test' }).firestore();
  await assertSucceeds(getDocs(collection(admin, 'farms')));
  await assertSucceeds(getDocs(query(collection(admin, 'sheds'), where('farmId', '==', 'farm-b'))));
  await assertSucceeds(setDoc(doc(admin, 'teamInvites/admin-invite'), {
    farmId: 'farm-b', email: 'new-member@example.test', fullName: 'New Member',
    phoneNumber: '+923001555555', role: 'FarmStaff', ownerUid: 'super-a', createdAt: new Date(),
  }));
  const profile = {
    uid: 'new-user', fullName: 'New User', email: 'new-user@example.test', phoneNumber: '',
    role: 'FarmOwner', preferredLanguage: 'en', isActive: true,
    mustChangePassword: true, createdAt: new Date(), updatedAt: new Date(),
  };
  await assertSucceeds(setDoc(doc(admin, 'users/new-user'), profile));
  await assertFails(setDoc(doc(admin, 'users/another-admin'), { ...profile, uid: 'another-admin', role: 'SuperAdmin' }));
  await assertFails(updateDoc(doc(admin, 'users/owner-a'), { role: 'SuperAdmin' }));
});

test('unauthenticated clients cannot access Firestore', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, 'farms/farm-a')));
  await assertFails(setDoc(doc(db, 'farms/public-farm'), { name: 'Public' }));
});
