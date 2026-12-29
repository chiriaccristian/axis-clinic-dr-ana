import { getTableConfig } from 'drizzle-orm/pg-core';
import {
  appointments,
  auditLog,
  consentDocuments,
  consentRecommendationImages,
  consentSignatures,
  consentTemplates,
  consentTemplateVersions,
  digestRuns,
  expenseCategories,
  locations,
  moneyEntries,
  passkeys,
  patientPhotos,
  patients,
  procedures,
  sessions,
  tenants,
  users,
  userSignatures,
  webauthnChallenges,
} from './schema';

function foreignKeys(table: Parameters<typeof getTableConfig>[0]) {
  return getTableConfig(table).foreignKeys.map((fk) => {
    const ref = fk.reference();
    return {
      columns: ref.columns.map((c) => c.name),
      to: getTableConfig(ref.foreignTable).name,
      onDelete: fk.onDelete,
    };
  });
}

describe('schema', () => {
  it('ties every business table to a practice', () => {
    expect(foreignKeys(auditLog)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
    ]);
    expect(foreignKeys(users)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
    ]);
    for (const table of [locations, procedures]) {
      expect(foreignKeys(table)).toEqual([
        { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
      ]);
    }
    expect(foreignKeys(patients)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
      { columns: ['created_by'], to: 'users', onDelete: 'no action' },
    ]);
    expect(foreignKeys(appointments)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
      { columns: ['location_id'], to: 'locations', onDelete: 'no action' },
      { columns: ['procedure_id'], to: 'procedures', onDelete: 'no action' },
      { columns: ['patient_id'], to: 'patients', onDelete: 'no action' },
      { columns: ['created_by'], to: 'users', onDelete: 'no action' },
    ]);
    expect(foreignKeys(digestRuns)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
    ]);
    expect(getTableConfig(digestRuns).primaryKeys).toHaveLength(1);
    expect(foreignKeys(patientPhotos)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
      { columns: ['patient_id'], to: 'patients', onDelete: 'no action' },
      { columns: ['created_by'], to: 'users', onDelete: 'no action' },
    ]);
    expect(foreignKeys(expenseCategories)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
    ]);
    expect(foreignKeys(moneyEntries)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
      {
        columns: ['category_id'],
        to: 'expense_categories',
        onDelete: 'no action',
      },
      { columns: ['created_by'], to: 'users', onDelete: 'no action' },
    ]);
    expect(foreignKeys(consentTemplates)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
    ]);
    expect(foreignKeys(consentTemplateVersions)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
      {
        columns: ['template_id'],
        to: 'consent_templates',
        onDelete: 'no action',
      },
      { columns: ['created_by'], to: 'users', onDelete: 'no action' },
    ]);
    expect(foreignKeys(consentDocuments)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
      { columns: ['patient_id'], to: 'patients', onDelete: 'no action' },
      {
        columns: ['template_version_id'],
        to: 'consent_template_versions',
        onDelete: 'no action',
      },
      { columns: ['created_by'], to: 'users', onDelete: 'no action' },
    ]);
    expect(foreignKeys(consentSignatures)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
      {
        columns: ['document_id'],
        to: 'consent_documents',
        onDelete: 'cascade',
      },
      { columns: ['user_id'], to: 'users', onDelete: 'no action' },
    ]);
    expect(foreignKeys(consentRecommendationImages)).toEqual([
      {
        columns: ['template_id'],
        to: 'consent_templates',
        onDelete: 'no action',
      },
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
      { columns: ['updated_by'], to: 'users', onDelete: 'no action' },
    ]);
    expect(getTableConfig(tenants).foreignKeys).toEqual([]);
  });

  it('drops the sessions and signature of a deleted user', () => {
    expect(foreignKeys(sessions)).toEqual([
      { columns: ['user_id'], to: 'users', onDelete: 'cascade' },
    ]);
    expect(foreignKeys(userSignatures)).toEqual([
      { columns: ['user_id'], to: 'users', onDelete: 'cascade' },
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
    ]);
    expect(foreignKeys(passkeys)).toEqual([
      { columns: ['tenant_id'], to: 'tenants', onDelete: 'no action' },
      { columns: ['user_id'], to: 'users', onDelete: 'cascade' },
    ]);
    expect(foreignKeys(webauthnChallenges)).toEqual([
      { columns: ['user_id'], to: 'users', onDelete: 'cascade' },
    ]);
  });

  it('indexes the lookups the repositories make', () => {
    const names = [
      auditLog,
      users,
      sessions,
      locations,
      procedures,
      patients,
      appointments,
      expenseCategories,
      moneyEntries,
      patientPhotos,
      consentTemplates,
      consentTemplateVersions,
      consentDocuments,
      consentSignatures,
      passkeys,
      webauthnChallenges,
    ].flatMap((table) =>
      getTableConfig(table).indexes.map((index) => index.config.name),
    );
    expect(names).toEqual([
      'audit_log_entity_idx',
      'users_tenant_idx',
      'sessions_user_idx',
      'locations_tenant_idx',
      'procedures_tenant_idx',
      'patients_tenant_idx',
      'patients_number_idx',
      'patients_search_idx',
      'appointments_tenant_starts_idx',
      'appointments_patient_idx',
      'expense_categories_tenant_name_idx',
      'money_entries_tenant_occurred_idx',
      'patient_photos_patient_idx',
      'consent_templates_tenant_key_idx',
      'consent_template_versions_template_version_idx',
      'consent_documents_patient_idx',
      'consent_documents_sequence_idx',
      'consent_signatures_document_block_idx',
      'passkeys_user_idx',
      'webauthn_challenges_expires_idx',
    ]);
    expect(getTableConfig(moneyEntries).checks.map((c) => c.name)).toEqual([
      'money_entries_amount_positive',
      'money_entries_kind_fields',
    ]);
    expect(getTableConfig(appointments).checks.map((c) => c.name)).toEqual([
      'appointments_ends_after_start',
    ]);
    expect(getTableConfig(procedures).checks.map((c) => c.name)).toEqual([
      'procedures_duration_positive',
    ]);
  });
});
