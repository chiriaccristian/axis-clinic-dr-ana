/** A row of the laboratory's service catalog, as `GET /api/services` returns it. */
export interface CatalogService {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  category: string | null;
  /** Price per element, in bani (1 RON = 100 bani). Null when not set. */
  priceBani: number | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Body of `POST /api/services` and `PUT /api/services/:id`. */
export interface ServiceInput {
  name: string;
  description?: string | null;
  category?: string | null;
  priceBani?: number | null;
  /** Only on update: false takes the service out of the catalog. */
  active?: boolean;
}

/** One service of a price list import. */
export interface PriceListItem {
  name: string;
  priceBani: number;
}

/** Body of `POST /api/services/import`. */
export interface PriceListImportInput {
  items: PriceListItem[];
}

/** What `POST /api/services/import` did. */
export interface PriceListImportResult {
  created: number;
  updated: number;
  unchanged: number;
}

export const SERVICE_NAME_MAX = 120;
export const SERVICE_TEXT_MAX = 500;
/** 1.000.000 RON, far above any dental lab price; catches typos. */
export const SERVICE_PRICE_MAX_BANI = 100_000_000;
export const PRICE_LIST_MAX_ITEMS = 500;

/** Collapses runs of whitespace and trims: the form a name is stored in. */
export function cleanServiceName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

/**
 * The key two names are compared by: case, diacritics and spacing do not
 * count, so "CMC pe  Impl." and "Cmc pe impl." are the same service.
 */
export function serviceNameKey(name: string): string {
  return cleanServiceName(name)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s*([.,;:()/+-])\s*/g, '$1');
}

/** Error codes of `validateServiceInput`; they are also API error codes. */
export type ServiceInputError =
  | 'invalid_name'
  | 'invalid_description'
  | 'invalid_category'
  | 'invalid_price'
  | 'invalid_active';

function optionalText(
  value: unknown,
  error: ServiceInputError,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > SERVICE_TEXT_MAX) throw error;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function isPrice(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= SERVICE_PRICE_MAX_BANI
  );
}

/**
 * Checks an unknown request body. Returns the clean input or the code of the
 * first invalid field. `partial` allows leaving the name out (updates).
 */
export function validateServiceInput(
  raw: unknown,
  options: { partial?: boolean } = {},
):
  | { ok: true; value: Partial<ServiceInput> }
  | { ok: false; error: ServiceInputError } {
  if (typeof raw !== 'object' || raw === null)
    return { ok: false, error: 'invalid_name' };
  const body = raw as Record<string, unknown>;
  const value: Partial<ServiceInput> = {};
  try {
    if (body['name'] !== undefined || !options.partial) {
      const name = body['name'];
      if (typeof name !== 'string') throw 'invalid_name';
      const clean = cleanServiceName(name);
      if (clean === '' || clean.length > SERVICE_NAME_MAX) throw 'invalid_name';
      value.name = clean;
    }
    const description = optionalText(
      body['description'],
      'invalid_description',
    );
    if (description !== undefined) value.description = description;
    const category = optionalText(body['category'], 'invalid_category');
    if (category !== undefined) value.category = category;
    const price = body['priceBani'];
    if (price !== undefined) {
      if (price !== null && !isPrice(price)) throw 'invalid_price';
      value.priceBani = price;
    }
    const active = body['active'];
    if (active !== undefined) {
      if (typeof active !== 'boolean') throw 'invalid_active';
      value.active = active;
    }
  } catch (error) {
    return { ok: false, error: error as ServiceInputError };
  }
  return { ok: true, value };
}

/**
 * Reads a price as people type it: "210", "210,50", "1.500", "1 500 lei".
 * Returns bani, or null when the text is not a price.
 */
export function parsePriceToBani(text: string): number | null {
  let s = text
    .toLowerCase()
    .replace(/lei|ron/g, '')
    .replace(/\s/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  if (s.includes(',') && s.includes('.')) {
    // Romanian style: dots group thousands, the comma marks decimals.
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const bani = Math.round(Number(s) * 100);
  return bani <= SERVICE_PRICE_MAX_BANI ? bani : null;
}

/** A line of pasted price list text that could not be read. */
export interface PriceListIssue {
  /** 1-based line number in the pasted text. */
  line: number;
  text: string;
  reason: 'no_price' | 'no_name' | 'name_too_long';
}

/** A line whose service was named again further down; the later line wins. */
export interface PriceListDuplicate {
  line: number;
  name: string;
  priceBani: number;
  /** The line that replaces it. */
  keptLine: number;
}

export interface ParsedPriceList {
  /** One item per service, in the order of their last appearance. */
  items: Array<PriceListItem & { line: number }>;
  duplicates: PriceListDuplicate[];
  issues: PriceListIssue[];
}

/**
 * Reads a price list pasted from a spreadsheet: one service per line, name
 * then price, separated by a tab (what Excel copies), a semicolon or spaces.
 * Empty lines are skipped. When a name repeats (case and spacing aside), the
 * last line wins, as in a list where new prices were added at the end.
 */
export function parsePriceList(text: string): ParsedPriceList {
  const byKey = new Map<string, PriceListItem & { line: number }>();
  const duplicates: PriceListDuplicate[] = [];
  const issues: PriceListIssue[] = [];

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const content = raw.trim();
    if (content === '') return;

    const cells = content.includes('\t')
      ? content.split('\t')
      : content.includes(';')
        ? content.split(';')
        : null;
    let name: string;
    let priceText: string;
    if (cells) {
      const filled = cells.map((cell) => cell.trim()).filter(Boolean);
      name = filled[0] ?? '';
      priceText = filled[1] ?? '';
    } else {
      const match = /^(.*?)\s+([\d.,\s]+(?:\s*(?:lei|ron))?)$/i.exec(content);
      name = match?.[1] ?? content;
      priceText = match?.[2] ?? '';
    }

    const clean = cleanServiceName(name);
    const priceBani = parsePriceToBani(priceText);
    if (clean === '') {
      issues.push({ line, text: content, reason: 'no_name' });
      return;
    }
    if (priceBani === null) {
      issues.push({ line, text: content, reason: 'no_price' });
      return;
    }
    if (clean.length > SERVICE_NAME_MAX) {
      issues.push({ line, text: content, reason: 'name_too_long' });
      return;
    }

    const key = serviceNameKey(clean);
    const previous = byKey.get(key);
    if (previous) {
      duplicates.push({
        line: previous.line,
        name: previous.name,
        priceBani: previous.priceBani,
        keptLine: line,
      });
      byKey.delete(key);
    }
    byKey.set(key, { name: clean, priceBani, line });
  });

  return { items: [...byKey.values()], duplicates, issues };
}

/** What an import will do to a catalog; computed the same way on both sides. */
export interface PriceListPlan<S extends { id: string } = CatalogService> {
  create: PriceListItem[];
  update: Array<{ service: S; item: PriceListItem }>;
  unchanged: S[];
}

/**
 * Matches price list items to the catalog by name key. A known service gets
 * the new price (and is made active again); an unknown one is created.
 */
export function planPriceListImport<
  S extends {
    id: string;
    name: string;
    priceBani: number | null;
    active: boolean;
  },
>(catalog: readonly S[], items: readonly PriceListItem[]): PriceListPlan<S> {
  const byKey = new Map(catalog.map((s) => [serviceNameKey(s.name), s]));
  const plan: PriceListPlan<S> = { create: [], update: [], unchanged: [] };
  // A repeated name keeps its last price, like `parsePriceList`.
  const latest = new Map<string, PriceListItem>();
  for (const item of items) latest.set(serviceNameKey(item.name), item);
  for (const [key, item] of latest) {
    const service = byKey.get(key);
    if (!service) plan.create.push(item);
    else if (service.priceBani !== item.priceBani || !service.active)
      plan.update.push({ service, item });
    else plan.unchanged.push(service);
  }
  return plan;
}
