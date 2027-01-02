import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
/** Exercise either native controls or the current Radix Select UI. */
export async function selectValue(element: HTMLElement, value: string) {
  const user = userEvent.setup();
  if (element instanceof HTMLSelectElement)
    return user.selectOptions(element, value);
  await user.click(element);
  const option = [...document.querySelectorAll("select option")].find(
    (item) => (item as HTMLOptionElement).value === value,
  );
  const text =
    option?.textContent ??
    (
      { fictional: "模拟资料", authorized: "已获授权的学员资料" } as Record<
        string,
        string
      >
    )[value];
  if (!text) throw new Error(`No select option for ${value}`);
  await user.click(await screen.findByRole("option", { name: text }));
}
