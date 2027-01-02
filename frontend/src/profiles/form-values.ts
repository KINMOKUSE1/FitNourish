import { fields, type Profile, type Step } from "./fields";
export type ProfileValues = Record<string, string | string[]>;
export function valuesFor(profile: Profile, step: Step): ProfileValues {
  const group = profile[step] as Record<string, unknown>;
  return Object.fromEntries(
    fields[step].map((field) => [
      field.name,
      field.multi
        ? ((group[field.name] as string[] | null) ?? [])
        : group[field.name] == null
          ? ""
          : String(group[field.name]),
    ]),
  );
}
export function profileGroup(
  step: Step,
  values: ProfileValues,
  names?: string[],
) {
  return Object.fromEntries(
    fields[step]
      .filter((f) => !names || names.includes(f.name))
      .map((field) => {
        const value = values[field.name] ?? "";
        return [
          field.name,
          Array.isArray(value)
            ? value
            : value.trim() === ""
              ? null
              : field.numeric
                ? Number(value)
                : value.trim(),
        ];
      }),
  );
}
