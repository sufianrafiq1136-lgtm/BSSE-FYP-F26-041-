import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { PasswordHasherService } from '../auth/crypto/password-hasher.service';
import AppDataSource from './data-source';
import { PlatformRole, UserEntity, UserStatus } from './entities';

loadEnv({
  path: resolve(process.cwd(), '.env'),
  quiet: true,
});

function readRequiredBootstrapVar(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

async function bootstrapSuperAdmin(): Promise<void> {
  const email = readRequiredBootstrapVar('BOOTSTRAP_ADMIN_EMAIL').toLowerCase();
  const username = readRequiredBootstrapVar(
    'BOOTSTRAP_ADMIN_USERNAME',
  ).toLowerCase();
  const fullName = readRequiredBootstrapVar('BOOTSTRAP_ADMIN_FULL_NAME');
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? '';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL must be a valid email address.');
  }
  if (!/^[a-z0-9._-]{3,100}$/.test(username)) {
    throw new Error(
      'BOOTSTRAP_ADMIN_USERNAME must be 3-100 characters (lowercase letters, digits, dots, underscores, hyphens).',
    );
  }
  if (password.length < 12 || password.length > 128) {
    throw new Error(
      'BOOTSTRAP_ADMIN_PASSWORD must be between 12 and 128 characters.',
    );
  }

  await AppDataSource.initialize();
  try {
    const userRepo = AppDataSource.getRepository(UserEntity);
    const existingSuperAdmin = await userRepo.findOne({
      where: { platformRole: PlatformRole.SUPER_ADMIN },
    });

    if (existingSuperAdmin) {
      console.log(
        `Super Admin already exists (username: ${existingSuperAdmin.username}). Skipping bootstrap.`,
      );
      return;
    }

    const existingConflict = await userRepo.findOne({
      where: [{ email }, { username }],
    });
    if (existingConflict) {
      throw new Error(
        'Cannot bootstrap Super Admin: email or username is already assigned to another account.',
      );
    }

    const hasher = new PasswordHasherService();
    const passwordHash = await hasher.hash(password);

    const created = userRepo.create({
      email,
      username,
      fullName,
      passwordHash,
      platformRole: PlatformRole.SUPER_ADMIN,
      status: UserStatus.ACTIVE,
      tokenVersion: 1,
      mustChangePassword: true,
    });
    await userRepo.save(created);
    console.log(
      `Initial Super Admin created (username: ${created.username}, mustChangePassword: true).`,
    );
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

bootstrapSuperAdmin().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Super Admin bootstrap failed: ${message}`);
  process.exit(1);
});
