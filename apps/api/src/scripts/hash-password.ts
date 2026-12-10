import { hashPassword } from '../services/password';

const pwd = process.argv[2];
if (!pwd || pwd.length < 12) {
  console.error('Uso: pnpm --filter @maria/api hash-password "una clave de mínimo 12 caracteres"');
  process.exit(1);
}
console.log(`ADMIN_PASSWORD_HASH=${hashPassword(pwd)}`);
