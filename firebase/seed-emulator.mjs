const projectId = 'demo-smartpoultry';
const authBase = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const firestoreBase = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`;
const password = 'FarmDemo!2026'; // Emulator-only seed password; never use outside local testing.

async function authUser(email, displayName) {
  const response = await fetch(`${authBase}/accounts:signUp?key=fake-api-key`, {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({email, password, displayName, returnSecureToken:true}),
  });
  const data = await response.json();
  if (response.ok) return data.localId;
  if (data.error?.message !== 'EMAIL_EXISTS') throw new Error(`Auth emulator: ${data.error?.message ?? response.status}`);
  const login = await fetch(`${authBase}/accounts:signInWithPassword?key=fake-api-key`, {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({email, password, returnSecureToken:true}),
  });
  const signedIn = await login.json();
  if (!login.ok) throw new Error(`Existing seed account has a different password: ${email}`);
  return signedIn.localId;
}

const field = (key,value) => ['createdAt','updatedAt','assignedAt'].includes(key)
  ? {timestampValue:value}
  : typeof value === 'boolean' ? {booleanValue:value}
  : typeof value === 'number' ? {integerValue:String(value)}
  : {stringValue:String(value)};

async function put(collection, id, data) {
  const fields = Object.fromEntries(Object.entries(data).map(([key,value])=>[key,field(key,value)]));
  const response = await fetch(`${firestoreBase}/${collection}/${encodeURIComponent(id)}`, {
    method:'PATCH', headers:{'Authorization':'Bearer owner','Content-Type':'application/json'},
    body:JSON.stringify({fields}),
  });
  if (!response.ok) throw new Error(`Firestore seed failed for ${collection}/${id}: ${await response.text()}`);
}

const adminUid = await authUser('admin@smartpoultry.test','Demo Super Admin');
const ownerUid = await authUser('owner@smartpoultry.test','Demo Farm Owner');
const managerUid = await authUser('manager@smartpoultry.test','Demo Farm Manager');
const now = new Date().toISOString();
for (const [uid, fullName, email, role] of [
  [adminUid,'Demo Super Admin','admin@smartpoultry.test','SuperAdmin'],
  [ownerUid,'Demo Farm Owner','owner@smartpoultry.test','FarmOwner'],
  [managerUid,'Demo Farm Manager','manager@smartpoultry.test','FarmManager'],
]) await put('users',uid,{uid,fullName,email,phoneNumber:'',role,preferredLanguage:'en',isActive:true,createdAt:now,updatedAt:now});

await put('farms','farm-pilot-1',{id:'farm-pilot-1',name:'Demo Poultry Farm',location:'Lahore',ownerId:ownerUid,description:'Local emulator seed',isActive:true,createdAt:now,updatedAt:now});
await put('farmManagerAssignments',`farm-pilot-1_${managerUid}`,{id:`farm-pilot-1_${managerUid}`,farmId:'farm-pilot-1',managerUid,assignedBy:adminUid,assignedAt:now,isActive:true});
await put('sheds','shed-pilot-1',{id:'shed-pilot-1',farmId:'farm-pilot-1',name:'EC Shed 1',capacity:20000,shedType:'EC Broiler',status:'Active',createdAt:now,updatedAt:now});

console.log('Emulator seed complete. Sign in with:');
console.log(`  Super Admin: admin@smartpoultry.test / ${password}`);
console.log(`  Farm Owner:  owner@smartpoultry.test / ${password}`);
console.log(`  Manager:     manager@smartpoultry.test / ${password}`);
console.log('These accounts and passwords are only for the local demo-smartpoultry emulators.');
