import { HttpError } from '@org/cabinet-api-core';
import {
  AuditRepository,
  passkeys,
  users,
  webauthnChallenges,
  type Db,
} from '@org/cabinet-api-data';
import {
  asRecord,
  type PasskeyInfo,
  type SessionUser,
} from '@org/cabinet-models';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { and, asc, eq, gt, isNull, lt } from 'drizzle-orm';
import type { AuthService } from './auth.service';

/** Where the app is served: passkeys only work on this exact address. */
export interface PasskeyConfig {
  /** e.g. https://cabinet.example.com */
  origin: string;
  /** The host name of `origin`; a passkey belongs to it. */
  rpId: string;
  /** Shown by the phone when it asks for the fingerprint or face. */
  rpName: string;
}

/**
 * Reads the app's public address (`WEBAUTHN_ORIGIN`). Empty = passkeys off.
 * Plain HTTP is allowed only on localhost, as browsers do.
 */
export function readPasskeyConfig(
  origin: string | undefined,
  rpName: string,
): PasskeyConfig | null {
  if (!origin?.trim()) return null;
  let url: URL;
  try {
    url = new URL(origin.trim());
  } catch {
    throw new Error(
      'WEBAUTHN_ORIGIN must be a URL like https://cabinet.example.com',
    );
  }
  const local = url.hostname === 'localhost';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('WEBAUTHN_ORIGIN must use https');
  }
  return { origin: url.origin, rpId: url.hostname, rpName };
}

/** How long a challenge may wait for the fingerprint or face. */
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;

const failed = () =>
  new HttpError(401, 'passkey_failed', 'Passkey verification failed');

/** The browser's answer must at least look like a credential. */
function credentialId(response: unknown): string {
  const body = asRecord(response);
  const id = body['id'];
  if (
    typeof id !== 'string' ||
    id.length === 0 ||
    id.length > 1024 ||
    body['type'] !== 'public-key' ||
    typeof body['response'] !== 'object' ||
    body['response'] === null
  ) {
    throw new HttpError(400, 'invalid_credential', 'Invalid input');
  }
  return id;
}

const toInfo = (row: {
  id: string;
  name: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}): PasskeyInfo => ({
  id: row.id,
  name: row.name,
  createdAt: row.createdAt.toISOString(),
  lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
});

const infoColumns = {
  id: passkeys.id,
  name: passkeys.name,
  createdAt: passkeys.createdAt,
  lastUsedAt: passkeys.lastUsedAt,
};

/**
 * Login with a passkey (WebAuthn): a device is added only by a user who is
 * already logged in with Google, and then logs that same user in with its
 * fingerprint, face or screen lock. Only active accounts get in. The
 * server keeps public keys only.
 */
export class PasskeysService {
  private readonly audit: AuditRepository;

  constructor(
    private readonly db: Db,
    private readonly auth: AuthService,
    private readonly config: PasskeyConfig,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.audit = new AuditRepository(db);
  }

  /** Step 1 of adding a device: what the browser passes to the device. */
  async registrationOptions(
    user: SessionUser,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const existing = await this.db
      .select({ id: passkeys.credentialId, transports: passkeys.transports })
      .from(passkeys)
      .where(
        and(eq(passkeys.tenantId, user.tenantId), eq(passkeys.userId, user.id)),
      );
    const options = await generateRegistrationOptions({
      rpName: this.config.rpName,
      rpID: this.config.rpId,
      userID: new TextEncoder().encode(user.id),
      userName: user.email,
      userDisplayName: user.name ?? user.email,
      attestationType: 'none',
      excludeCredentials: existing,
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
      timeout: CHALLENGE_TTL_MS,
    });
    await this.saveChallenge(options.challenge, 'register', user.id);
    return options;
  }

  /** Step 2 of adding a device: checks its answer and keeps its key. */
  async register(
    user: SessionUser,
    response: unknown,
    name: string,
  ): Promise<PasskeyInfo> {
    credentialId(response);
    let verified;
    try {
      verified = await verifyRegistrationResponse({
        response: response as RegistrationResponseJSON,
        expectedChallenge: (challenge) =>
          this.useChallenge(challenge, 'register', user.id),
        expectedOrigin: this.config.origin,
        expectedRPID: this.config.rpId,
        requireUserVerification: true,
      });
    } catch {
      throw failed();
    }
    if (!verified.verified) throw failed();
    const { credential } = verified.registrationInfo;
    const [row] = await this.db
      .insert(passkeys)
      .values({
        tenantId: user.tenantId,
        userId: user.id,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        transports: credential.transports ?? [],
        name,
      })
      .onConflictDoNothing({ target: passkeys.credentialId })
      .returning(infoColumns);
    if (!row) {
      throw new HttpError(409, 'passkey_exists', 'Device already added');
    }
    await this.record(user, 'create', row.id);
    return toInfo(row);
  }

  /** Step 1 of a login: a challenge for any passkey of this address. */
  async loginOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
    const options = await generateAuthenticationOptions({
      rpID: this.config.rpId,
      userVerification: 'required',
      timeout: CHALLENGE_TTL_MS,
    });
    await this.saveChallenge(options.challenge, 'login', null);
    return options;
  }

  /**
   * Step 2 of a login: the device signed the challenge. Gives a session
   * to its user, if that account is still active.
   */
  async login(
    response: unknown,
  ): Promise<{ token: string; user: SessionUser }> {
    const id = credentialId(response);
    const [row] = await this.db
      .select({
        passkeyId: passkeys.id,
        publicKey: passkeys.publicKey,
        counter: passkeys.counter,
        transports: passkeys.transports,
        user: {
          id: users.id,
          tenantId: users.tenantId,
          role: users.role,
          email: users.email,
          name: users.name,
        },
      })
      .from(passkeys)
      .innerJoin(users, eq(users.id, passkeys.userId))
      .where(and(eq(passkeys.credentialId, id), eq(users.status, 'active')));
    if (!row) throw failed();

    // The device names its user; it must be the passkey's owner.
    const handle = asRecord(asRecord(response)['response'])['userHandle'];
    if (
      handle !== undefined &&
      handle !== Buffer.from(row.user.id).toString('base64url')
    ) {
      throw failed();
    }

    let verified;
    try {
      verified = await verifyAuthenticationResponse({
        response: response as AuthenticationResponseJSON,
        expectedChallenge: (challenge) =>
          this.useChallenge(challenge, 'login', null),
        expectedOrigin: this.config.origin,
        expectedRPID: this.config.rpId,
        credential: {
          id,
          publicKey: Buffer.from(row.publicKey, 'base64url'),
          counter: row.counter,
          transports: row.transports,
        },
        requireUserVerification: true,
      });
    } catch {
      throw failed();
    }
    if (!verified.verified) throw failed();

    await this.db
      .update(passkeys)
      .set({
        counter: verified.authenticationInfo.newCounter,
        lastUsedAt: this.now(),
      })
      .where(eq(passkeys.id, row.passkeyId));
    return this.auth.startSession(row.user);
  }

  /** The user's own devices, oldest first. */
  async list(user: SessionUser): Promise<PasskeyInfo[]> {
    const rows = await this.db
      .select(infoColumns)
      .from(passkeys)
      .where(
        and(eq(passkeys.tenantId, user.tenantId), eq(passkeys.userId, user.id)),
      )
      .orderBy(asc(passkeys.createdAt));
    return rows.map(toInfo);
  }

  /** Removes one of the user's own devices, e.g. a lost phone. */
  async remove(user: SessionUser, id: string): Promise<void> {
    const [row] = await this.db
      .delete(passkeys)
      .where(
        and(
          eq(passkeys.id, id),
          eq(passkeys.tenantId, user.tenantId),
          eq(passkeys.userId, user.id),
        ),
      )
      .returning({ id: passkeys.id });
    if (!row) throw new HttpError(404, 'not_found', 'Device not found');
    await this.record(user, 'delete', row.id);
  }

  private async saveChallenge(
    challenge: string,
    purpose: 'register' | 'login',
    userId: string | null,
  ): Promise<void> {
    const now = this.now();
    await this.db
      .delete(webauthnChallenges)
      .where(lt(webauthnChallenges.expiresAt, now));
    await this.db.insert(webauthnChallenges).values({
      challenge,
      purpose,
      userId,
      expiresAt: new Date(now.getTime() + CHALLENGE_TTL_MS),
    });
  }

  /** True once for a live challenge of this kind (and user): it is spent. */
  private async useChallenge(
    challenge: string,
    purpose: 'register' | 'login',
    userId: string | null,
  ): Promise<boolean> {
    const rows = await this.db
      .delete(webauthnChallenges)
      .where(
        and(
          eq(webauthnChallenges.challenge, challenge),
          eq(webauthnChallenges.purpose, purpose),
          gt(webauthnChallenges.expiresAt, this.now()),
          userId === null
            ? isNull(webauthnChallenges.userId)
            : eq(webauthnChallenges.userId, userId),
        ),
      )
      .returning({ challenge: webauthnChallenges.challenge });
    return rows.length === 1;
  }

  private record(
    user: SessionUser,
    action: 'create' | 'delete',
    entityId: string,
  ): Promise<void> {
    return this.audit.record({
      tenantId: user.tenantId,
      actorId: user.id,
      action,
      entityType: 'passkey',
      entityId,
    });
  }
}
