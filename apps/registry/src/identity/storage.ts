import type { D1DatabaseLike } from '../worker/env';
import type { IdentityConfig } from './config';
import { LOGIN_SECONDS, SESSION_SECONDS } from './config';

export interface PendingLogin { verifier: string; nonce: string; expires_at: number }
export interface AccountSession { issuer: string; subject: string; expires_at: number }

export class IdentityStore {
  constructor(private readonly database: D1DatabaseLike) {}

  async start(stateHash: string, browserHash: string, config: IdentityConfig, verifier: string, nonce: string, expires: number) {
    await this.database.prepare('INSERT INTO registry_login_requests (state_hash,browser_hash,issuer,client_id,verifier,nonce,expires_at) VALUES (?,?,?,?,?,?,?)')
      .bind(stateHash, browserHash, config.issuer, config.clientId, verifier, nonce, expires).run();
  }

  async consume(stateHash: string, browserHash: string, config: IdentityConfig, current: number): Promise<PendingLogin | null> {
    // One primary mutation, not a read followed by delete: concurrent callbacks have one winner.
    const pending = await this.database.prepare('DELETE FROM registry_login_requests WHERE state_hash=? AND browser_hash=? AND issuer=? AND client_id=? AND expires_at>? RETURNING verifier,nonce,expires_at')
      .bind(stateHash, browserHash, config.issuer, config.clientId, current).first<PendingLogin>();
    if (pending && (!Number.isSafeInteger(pending.expires_at) || pending.expires_at <= current
      || pending.expires_at > current + LOGIN_SECONDS || typeof pending.verifier !== 'string'
      || !/^[A-Za-z0-9._~-]{43,128}$/.test(pending.verifier) || typeof pending.nonce !== 'string'
      || !/^[A-Za-z0-9_-]{43}$/.test(pending.nonce))) {
      throw new Error('Invalid pending login state.');
    }
    return pending;
  }

  async create(sessionHash: string, config: IdentityConfig, subject: string, expires: number) {
    await this.database.prepare('INSERT INTO registry_app_sessions (session_hash,issuer,subject,client_id,expires_at) VALUES (?,?,?,?,?)')
      .bind(sessionHash, config.issuer, subject, config.clientId, expires).run();
  }

  async current(sessionHash: string, config: IdentityConfig, current: number): Promise<AccountSession | null> {
    const account = await this.database.prepare('SELECT issuer,subject,expires_at FROM registry_app_sessions WHERE session_hash=? AND issuer=? AND client_id=? AND expires_at>?')
      .bind(sessionHash, config.issuer, config.clientId, current).first<AccountSession>();
    if (account && (account.issuer !== config.issuer || typeof account.subject !== 'string'
      || !account.subject || account.subject.length > 255 || !Number.isSafeInteger(account.expires_at)
      || account.expires_at <= current || account.expires_at > current + SESSION_SECONDS)) {
      throw new Error('Invalid registry session state.');
    }
    return account;
  }

  async revoke(sessionHash: string) {
    await this.database.prepare('DELETE FROM registry_app_sessions WHERE session_hash=?').bind(sessionHash).run();
  }

  async clean(current: number) {
    await this.database.prepare('DELETE FROM registry_login_requests WHERE expires_at<=?').bind(current).run();
    await this.database.prepare('DELETE FROM registry_app_sessions WHERE expires_at<=?').bind(current).run();
  }
}
