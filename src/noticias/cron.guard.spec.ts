import { describe, expect, it } from 'vitest';
import { CronGuard } from './cron.guard.js';

const contexto = (authorization?: string) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ headers: { authorization } }) }) }) as never;
const guard = (secreto?: string) => new CronGuard({ get: () => secreto } as never);

describe('CronGuard', () => {
  it('sin CRON_SECRET las tareas quedan deshabilitadas (503)', () => {
    expect(() => guard(undefined).canActivate(contexto('Bearer algo'))).toThrow(expect.objectContaining({ status: 503 }));
  });

  it('rechaza cabeceras ausentes o con otro secreto (401)', () => {
    const g = guard('secreto-largo-de-prueba');
    expect(() => g.canActivate(contexto())).toThrow(expect.objectContaining({ status: 401 }));
    expect(() => g.canActivate(contexto('Bearer otro-secreto-distinto'))).toThrow(expect.objectContaining({ status: 401 }));
    expect(() => g.canActivate(contexto('secreto-largo-de-prueba'))).toThrow(expect.objectContaining({ status: 401 }));
  });

  it('deja pasar con el Bearer correcto', () => {
    expect(guard('secreto-largo-de-prueba').canActivate(contexto('Bearer secreto-largo-de-prueba'))).toBe(true);
  });
});
