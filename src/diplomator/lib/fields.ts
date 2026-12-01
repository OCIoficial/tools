export type FieldKey = "firstName" | "lastName";

export interface FieldDef {
  key: FieldKey;
  label: string;
  /** Lower-cased, accent-free header names that auto-match this field. */
  aliases: string[];
}

/** Columns the diplomas need. Without a header row they are assigned in this order. */
export const FIELDS: FieldDef[] = [
  {
    key: "firstName",
    label: "First names",
    aliases: ["first names", "first name", "firstname", "first", "nombres", "nombre", "given name", "given names"],
  },
  {
    key: "lastName",
    label: "Last names",
    aliases: ["last names", "last name", "lastname", "last", "apellidos", "apellido", "surname", "surnames", "family name"],
  },
];

/** Column index assigned to each field, or null when unassigned. */
export type Mapping = Record<FieldKey, number | null>;

export const EMPTY_MAPPING: Mapping = { firstName: null, lastName: null };
