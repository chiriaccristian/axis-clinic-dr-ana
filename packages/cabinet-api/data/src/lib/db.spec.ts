const connector = vi.hoisted(() => ({
  getOptions: vi.fn(async () => ({ stream: () => undefined })),
  close: vi.fn(),
}));

vi.mock('@google-cloud/cloud-sql-connector', () => ({
  AuthTypes: { IAM: 'IAM' },
  IpAddressTypes: { PUBLIC: 'PUBLIC' },
  Connector: vi.fn(function Connector() {
    return connector;
  }),
}));

import { connectDb, readDbConfig } from './db';

describe('readDbConfig', () => {
  it('returns null without any database setting', () => {
    expect(readDbConfig({})).toBeNull();
  });

  it('reads a connection string', () => {
    expect(readDbConfig({ DATABASE_URL: 'postgres://localhost/test' })).toEqual(
      { kind: 'url', connectionString: 'postgres://localhost/test' },
    );
  });

  it('prefers Cloud SQL and needs its database and user', () => {
    expect(
      readDbConfig({
        CLOUD_SQL_INSTANCE: 'project:region:instance',
        DB_NAME: 'cabinet',
        DB_IAM_USER: 'api@project.iam',
        DATABASE_URL: 'postgres://ignored',
      }),
    ).toEqual({
      kind: 'cloud-sql',
      instanceConnectionName: 'project:region:instance',
      database: 'cabinet',
      iamUser: 'api@project.iam',
    });
    expect(() =>
      readDbConfig({ CLOUD_SQL_INSTANCE: 'project:region:instance' }),
    ).toThrow('CLOUD_SQL_INSTANCE needs DB_NAME and DB_IAM_USER');
  });
});

describe('connectDb', () => {
  it('opens a pool from a connection string and closes it', async () => {
    const connection = await connectDb({
      kind: 'url',
      connectionString: 'postgres://localhost:1/none',
    });

    expect(connection.db).toBeDefined();
    expect(typeof connection.migrate).toBe('function');
    await connection.close();
    expect(connector.close).not.toHaveBeenCalled();
  });

  it('goes through the Cloud SQL connector with IAM auth', async () => {
    const connection = await connectDb({
      kind: 'cloud-sql',
      instanceConnectionName: 'project:region:instance',
      database: 'cabinet',
      iamUser: 'api@project.iam',
    });

    expect(connector.getOptions).toHaveBeenCalledWith({
      instanceConnectionName: 'project:region:instance',
      ipType: 'PUBLIC',
      authType: 'IAM',
    });
    await connection.close();
    expect(connector.close).toHaveBeenCalledOnce();
  });

  it('fails a migration when the database cannot be reached', async () => {
    const connection = await connectDb({
      kind: 'url',
      connectionString: 'postgres://localhost:1/none',
    });

    await expect(connection.migrate('./migrations')).rejects.toThrow();
    await connection.close();
  });
});
