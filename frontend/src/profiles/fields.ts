import type { components } from "../api.generated";

export type Profile = components["schemas"]["ProfileView"];
export type Step = Profile["resumeStep"];
type Field = {
  name: string;
  label: string;
  type?: string;
  options?: [string, string][];
  numeric?: boolean;
  hint?: string;
  multi?: boolean;
  when?: { field: string; value: string };
  maxLength?: number;
};
export const titles: Record<Step, string> = {
  basic: "基础资料",
  goal: "目标",
  training: "训练条件",
  diet: "饮食条件",
  health: "健康限制",
};
export const fields: {
  [S in Step]: (Field & { name: Extract<keyof Profile[S], string> })[];
} = {
  basic: [
    { name: "displayName", label: "昵称" },
    { name: "birthDate", label: "出生日期", type: "date" },
    {
      name: "sex",
      label: "性别",
      options: [
        ["female", "女"],
        ["male", "男"],
        ["other", "其他"],
        ["undisclosed", "不愿透露"],
      ],
    },
    { name: "heightCm", label: "身高（cm）", numeric: true },
    {
      name: "weightKg",
      label: "当前体重（kg）",
      numeric: true,
      hint: "首次填写或更改数值会新增测量；留空不删除已有测量。",
    },
    { name: "bodyFatPercent", label: "体脂率（%，选填）", numeric: true },
    { name: "waistCm", label: "腰围（cm，选填）", numeric: true },
    { name: "hipCm", label: "臀围（cm，选填）", numeric: true },
    { name: "chestCm", label: "胸围（cm，选填）", numeric: true },
  ],
  goal: [
    { name: "primaryGoal", label: "主要目标", maxLength: 200 },
    { name: "targetWeightKg", label: "目标体重（kg，选填）", numeric: true },
    { name: "deadline", label: "目标期限（选填）", type: "date" },
    { name: "otherGoals", label: "其他目标（选填）", type: "textarea" },
  ],
  training: [
    {
      name: "experience",
      label: "训练经验",
      options: [
        ["beginner", "初学"],
        ["intermediate", "有训练经验"],
        ["advanced", "经验丰富"],
      ],
    },
    { name: "daysPerWeek", label: "每周可练天数", numeric: true },
    { name: "sessionMinutes", label: "单次时长（分钟）", numeric: true },
    { name: "location", label: "训练场所" },
    {
      name: "activityLevel",
      label: "日常活动水平",
      options: [
        ["sedentary", "久坐为主"],
        ["light", "轻度活动"],
        ["moderate", "中等活动"],
        ["high", "活动较多"],
      ],
    },
    {
      name: "availableDays",
      label: "可练星期（选填）",
      multi: true,
      options: [
        ["mon", "周一"],
        ["tue", "周二"],
        ["wed", "周三"],
        ["thu", "周四"],
        ["fri", "周五"],
        ["sat", "周六"],
        ["sun", "周日"],
      ],
    },
    { name: "equipment", label: "可用器械（选填）", type: "textarea" },
    { name: "preferences", label: "训练偏好（选填）", type: "textarea" },
  ],
  diet: [
    { name: "dietType", label: "饮食类型" },
    { name: "mealsPerDay", label: "每日餐次", numeric: true },
    {
      name: "allergies",
      label: "过敏情况",
      options: [
        ["none", "无已知过敏"],
        ["known", "有已知过敏"],
        ["unknown", "未知，待确认"],
      ],
    },
    {
      name: "allergyDetails",
      label: "过敏情况描述",
      type: "textarea",
      when: { field: "allergies", value: "known" },
    },
    { name: "restrictions", label: "忌口（选填）", type: "textarea" },
    { name: "preferences", label: "饮食偏好（选填）", type: "textarea" },
    { name: "cooking", label: "烹饪条件（选填）" },
    { name: "budget", label: "饮食预算（选填）" },
  ],
  health: [
    {
      name: "status",
      label: "伤病或运动限制",
      options: [
        ["none", "无已知限制"],
        ["known", "有伤病或运动限制"],
        ["unknown", "未知，待确认"],
      ],
    },
    {
      name: "details",
      label: "伤病或运动限制描述",
      type: "textarea",
      when: { field: "status", value: "known" },
    },
    { name: "precautions", label: "其他注意事项（选填）", type: "textarea" },
  ],
};
