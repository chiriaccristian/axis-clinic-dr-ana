import { locations, procedures, tenants, type Db } from '@org/cabinet-api-data';
import {
  EMPTY_PRACTICE_PROFILE,
  type Location,
  type LocationInput,
  type PracticeProfile,
  type Procedure,
  type ProcedureInput,
} from '@org/cabinet-models';
import { and, asc, desc, eq } from 'drizzle-orm';

const locationColumns = {
  id: locations.id,
  name: locations.name,
  address: locations.address,
  mapsUrl: locations.mapsUrl,
  color: locations.color,
  active: locations.active,
};

const profileColumns = {
  legalName: tenants.legalName,
  taxId: tenants.taxId,
  tradeRegister: tenants.tradeRegister,
  address: tenants.legalAddress,
  phone: tenants.phone,
  doctorName: tenants.doctorName,
  doctorTitle: tenants.doctorTitle,
  brandName: tenants.brandName,
  contactEmail: tenants.contactEmail,
  signOffName: tenants.signOffName,
};

const procedureColumns = {
  id: procedures.id,
  name: procedures.name,
  line: procedures.line,
  durationMin: procedures.durationMin,
  priceBani: procedures.priceBani,
  recallDays: procedures.recallDays,
  active: procedures.active,
};

/**
 * Locations and procedures of one practice. Every query filters by the
 * tenant, so one practice never reads or changes another's rows.
 */
export class Catalog {
  constructor(private readonly db: Db) {}

  /** Active ones first, then by name. */
  listLocations(tenantId: string): Promise<Location[]> {
    return this.db
      .select(locationColumns)
      .from(locations)
      .where(eq(locations.tenantId, tenantId))
      .orderBy(desc(locations.active), asc(locations.name));
  }

  async createLocation(
    tenantId: string,
    input: LocationInput,
  ): Promise<Location> {
    const [row] = await this.db
      .insert(locations)
      .values({ ...input, tenantId })
      .returning(locationColumns);
    return row;
  }

  /** Null when the location does not exist in this practice. */
  async updateLocation(
    tenantId: string,
    id: string,
    input: LocationInput,
  ): Promise<Location | null> {
    const [row] = await this.db
      .update(locations)
      .set(input)
      .where(and(eq(locations.tenantId, tenantId), eq(locations.id, id)))
      .returning(locationColumns);
    return row ?? null;
  }

  /** Active ones first, then surgery before aesthetics, then by name. */
  listProcedures(tenantId: string): Promise<Procedure[]> {
    return this.db
      .select(procedureColumns)
      .from(procedures)
      .where(eq(procedures.tenantId, tenantId))
      .orderBy(
        desc(procedures.active),
        asc(procedures.line),
        asc(procedures.name),
      );
  }

  async createProcedure(
    tenantId: string,
    input: ProcedureInput,
  ): Promise<Procedure> {
    const [row] = await this.db
      .insert(procedures)
      .values({ ...input, tenantId })
      .returning(procedureColumns);
    return row;
  }

  /** Null when the procedure does not exist in this practice. */
  async updateProcedure(
    tenantId: string,
    id: string,
    input: ProcedureInput,
  ): Promise<Procedure | null> {
    const [row] = await this.db
      .update(procedures)
      .set(input)
      .where(and(eq(procedures.tenantId, tenantId), eq(procedures.id, id)))
      .returning(procedureColumns);
    return row ?? null;
  }

  /** The company and doctor printed on consent forms. */
  async profile(tenantId: string): Promise<PracticeProfile> {
    const [row] = await this.db
      .select(profileColumns)
      .from(tenants)
      .where(eq(tenants.id, tenantId));
    return row ?? { ...EMPTY_PRACTICE_PROFILE };
  }

  async setProfile(
    tenantId: string,
    profile: PracticeProfile,
  ): Promise<PracticeProfile> {
    const { address, ...rest } = profile;
    await this.db
      .update(tenants)
      .set({ ...rest, legalAddress: address })
      .where(eq(tenants.id, tenantId));
    return this.profile(tenantId);
  }
}
