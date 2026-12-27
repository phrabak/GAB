// Built-in rows; saved tables replace the default rows entirely, including deleted ones.
import en from "@/i18n/locales/en.json";
import cs from "@/i18n/locales/cs.json";

const DICTIONARIES = { en, cs };
const CODES = Object.keys(DICTIONARIES);

export const TABLE_KEYS = ["school", "sport", "vaccination", "certificates", "administrative", "other"];
export const DEFAULT_UNIT = ",- Kč";

const isEmpty = (text) => !text?.trim();

// The number is editable; the unit (e.g. ",- Kč/hod") is kept as it was stored.
const splitPrice = (price) => {
  const [, number, unit] = /^(\d*)(.*)$/s.exec(price ?? "");
  return { number, unit: unit || DEFAULT_UNIT };
};

export const formatPrice = (row) => `${row.number}${row.unit}`;

// `labels` of each row holds every language; `label` the current one. Rows missing a label or a number are dropped.
export function resolvePriceList(stored, locale) {
  const defaultRows = (key) => DICTIONARIES[locale].priceList.tables[key].rows;

  const tables = {};
  for (const key of TABLE_KEYS) {
    const sourceRows =
      stored?.tables?.[key] ??
      defaultRows(key).map((row, index) => ({
        label: Object.fromEntries(CODES.map((code) => [code, DICTIONARIES[code].priceList.tables[key].rows[index].label])),
        price: row.price,
      }));

    tables[key] = sourceRows
      .map((source) => {
        const labels = { ...source.label };
        for (const code of CODES) labels[code] ??= "";
        return { label: labels[locale], labels, ...splitPrice(source.price) };
      })
      .filter((row) => !isEmpty(row.label) && !isEmpty(row.number));
  }

  return tables;
}

// Shape sent to the API: every label carries all known languages.
export function toPayload(tables, locale) {
  return {
    tables: Object.fromEntries(
      TABLE_KEYS.map((key) => [
        key,
        tables[key]
          .filter((row) => !isEmpty(row.label) && !isEmpty(row.number))
          .map((row) => ({ label: { ...row.labels, [locale]: row.label }, price: formatPrice(row) })),
      ]),
    ),
  };
}
