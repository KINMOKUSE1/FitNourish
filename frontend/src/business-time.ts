let fixedBusinessDate: string | null = null;

export function setBusinessDate(day: string | null) {
  fixedBusinessDate = day;
}

export function businessToday() {
  return (
    fixedBusinessDate ??
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())
  );
}

export function isDemoAccount() {
  return fixedBusinessDate !== null;
}
