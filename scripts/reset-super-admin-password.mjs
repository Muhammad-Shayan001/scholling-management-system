import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
let adminKey =
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const targetEmail = 'shayan.javed091@gmail.com';

const missingEnvironmentVariables = [
  ['NEXT_PUBLIC_SUPABASE_URL', supabaseUrl],
  ['NEXT_PUBLIC_SUPABASE_ANON_KEY', anonKey],
]
  .filter(([, value]) => !value?.trim())
  .map(([name]) => name);

if (missingEnvironmentVariables.length > 0) {
  throw new Error(
    `Missing ${missingEnvironmentVariables.join(', ')} in .env.local.`
  );
}

console.log(`Using Supabase project: ${new URL(supabaseUrl).host}`);

function promptSecret(prompt) {
  const { stdin, stdout } = process;

  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    throw new Error('Run this command in an interactive terminal.');
  }

  return new Promise((resolve, reject) => {
    let value = '';

    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    };

    const onData = (chunk) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003') {
          cleanup();
          reject(new Error('Password reset cancelled.'));
          return;
        }

        if (character === '\r' || character === '\n') {
          cleanup();
          resolve(value);
          return;
        }

        if (character === '\u0008' || character === '\u007f') {
          if (value.length > 0) {
            value = value.slice(0, -1);
            stdout.write('\b \b');
          }
          continue;
        }

        if (character >= ' ') {
          value += character;
          stdout.write('*');
        }
      }
    };

    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

if (!adminKey?.trim()) {
  console.log(
    "No Supabase server-side secret key is set in .env.local. Retrieve a new secret key from this project's Supabase Dashboard; it will not be saved."
  );
  adminKey = await promptSecret('Enter the new Supabase secret key: ');
}

if (!adminKey.trim()) {
  throw new Error('A Supabase server-side secret key is required to continue.');
}

const password = await promptSecret('Enter a new password (12+ characters): ');
const passwordConfirmation = await promptSecret('Confirm the new password: ');

if (password.length < 12) {
  throw new Error('Use a password with at least 12 characters.');
}

if (password !== passwordConfirmation) {
  throw new Error('Passwords do not match.');
}

const supabase = createClient(supabaseUrl, adminKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

let page = 1;
let targetUser = null;
const perPage = 1000;

while (!targetUser) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });

  if (error) {
    throw new Error(`Could not look up the Auth user: ${error.message}`);
  }

  targetUser = data.users.find(
    (user) => user.email?.toLowerCase() === targetEmail.toLowerCase()
  );

  if (targetUser || data.users.length < perPage) {
    break;
  }

  page += 1;
}

if (!targetUser) {
  throw new Error(
    `No Supabase Auth user found for ${targetEmail}. Check the project URL in .env.local.`
  );
}

const { data: profile, error: profileError } = await supabase
  .from('profiles')
  .update({
    role: 'super_admin',
    status: 'approved',
    is_active: true,
  })
  .eq('id', targetUser.id)
  .select('id, role')
  .maybeSingle();

if (profileError) {
  throw new Error(
    `Could not promote the profile. Run supabase/PROMOTE_SUPER_ADMIN.sql first: ${profileError.message}`
  );
}

if (!profile || profile.role !== 'super_admin') {
  throw new Error(
    'No matching profile was promoted. Run supabase/PROMOTE_SUPER_ADMIN.sql first.'
  );
}

const { error } = await supabase.auth.admin.updateUserById(targetUser.id, {
  password,
});

if (error) {
  throw new Error(
    `The profile is now super_admin, but the Auth password was not changed: ${error.message}`
  );
}

const authVerifier = createClient(supabaseUrl, anonKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
});
const { error: signInError } = await authVerifier.auth.signInWithPassword({
  email: targetEmail,
  password,
});

if (signInError) {
  throw new Error(
    `The password update succeeded, but Supabase rejected a sign-in verification: ${signInError.message}`
  );
}

console.log(
  `Verified sign-in for ${targetEmail}; its profile is an active super admin. Sign in to the app using the new password.`
);
