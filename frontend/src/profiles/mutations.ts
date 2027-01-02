import { api } from "../api";
import { checked } from "../requests";
import { profileGroup, type ProfileValues } from "./form-values";
import type { Step } from "./fields";
export async function saveProfile(
  step: Step,
  values: ProfileValues,
  revision: number,
  names?: string[],
) {
  return checked(
    await api.PATCH("/api/v1/me/profile", {
      params: { header: { "X-FitNourish-Request": "web" } },
      body: {
        revision,
        resumeStep: step,
        [step]: profileGroup(step, values, names),
      },
    }),
  );
}
