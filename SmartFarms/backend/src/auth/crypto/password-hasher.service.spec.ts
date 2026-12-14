import { PasswordHasherService } from './password-hasher.service';

describe('PasswordHasherService', () => {
  const hasher = new PasswordHasherService({ N: 1024 });

  it('hashes passwords with scrypt and unique random salts', async () => {
    const hashA = await hasher.hash('StrongPass123!');
    const hashB = await hasher.hash('StrongPass123!');

    expect(hashA).toMatch(/^scrypt\$1024\$8\$1\$/);
    expect(hashB).toMatch(/^scrypt\$1024\$8\$1\$/);
    expect(hashA).not.toBe(hashB);
  });

  it('verifies matching passwords and rejects non-matching passwords', async () => {
    const hash = await hasher.hash('CorrectHorseBattery99!');

    await expect(hasher.verify('CorrectHorseBattery99!', hash)).resolves.toBe(
      true,
    );
    await expect(hasher.verify('WrongPassword99!', hash)).resolves.toBe(false);
  });

  it('safely returns false for null, undefined, or malformed stored hashes', async () => {
    await expect(hasher.verify('AnyPassword123!', null)).resolves.toBe(false);
    await expect(hasher.verify('AnyPassword123!', undefined)).resolves.toBe(
      false,
    );
    await expect(hasher.verify('AnyPassword123!', 'not-a-hash')).resolves.toBe(
      false,
    );
  });
});
