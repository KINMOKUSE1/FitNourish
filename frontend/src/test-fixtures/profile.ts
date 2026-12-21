import type { components } from "../api.generated";
// Recorded from the public API with fictitious data.
export const emptyProfile: components["schemas"]["ProfileView"] = {
  studentId: "00000000-0000-4000-8000-000000000051",
  relationshipId: null,
  revision: 0,
  resumeStep: "basic",
  basic: {
    displayName: null,
    birthDate: null,
    sex: null,
    heightCm: null,
    weightKg: null,
    bodyFatPercent: null,
    waistCm: null,
    hipCm: null,
    chestCm: null,
  },
  goal: {
    primaryGoal: null,
    targetWeightKg: null,
    deadline: null,
    otherGoals: null,
  },
  training: {
    experience: null,
    daysPerWeek: null,
    sessionMinutes: null,
    location: null,
    activityLevel: null,
    availableDays: null,
    equipment: null,
    preferences: null,
  },
  diet: {
    dietType: null,
    mealsPerDay: null,
    allergies: null,
    allergyDetails: null,
    restrictions: null,
    preferences: null,
    cooking: null,
    budget: null,
  },
  health: {
    status: null,
    details: null,
    precautions: null,
  },
  latestMeasurements: {},
  completion: {
    completed: 0,
    required: 15,
    percent: 0.0,
    byStep: {
      basic: {
        completed: 0,
        required: 5,
        percent: 0.0,
      },
      goal: {
        completed: 0,
        required: 1,
        percent: 0.0,
      },
      training: {
        completed: 0,
        required: 5,
        percent: 0.0,
      },
      diet: {
        completed: 0,
        required: 3,
        percent: 0.0,
      },
      health: {
        completed: 0,
        required: 1,
        percent: 0.0,
      },
    },
  },
  readiness: {
    training: {
      ready: false,
      missingFields: [
        {
          path: "basic.displayName",
          label: "昵称",
          step: "basic",
        },
        {
          path: "basic.birthDate",
          label: "出生日期",
          step: "basic",
        },
        {
          path: "basic.sex",
          label: "性别",
          step: "basic",
        },
        {
          path: "basic.heightCm",
          label: "身高",
          step: "basic",
        },
        {
          path: "basic.weightKg",
          label: "当前体重",
          step: "basic",
        },
        {
          path: "goal.primaryGoal",
          label: "主要目标",
          step: "goal",
        },
        {
          path: "training.experience",
          label: "训练经验",
          step: "training",
        },
        {
          path: "training.daysPerWeek",
          label: "每周可练天数",
          step: "training",
        },
        {
          path: "training.sessionMinutes",
          label: "单次时长",
          step: "training",
        },
        {
          path: "training.location",
          label: "训练场所",
          step: "training",
        },
        {
          path: "training.activityLevel",
          label: "日常活动水平",
          step: "training",
        },
        {
          path: "health.status",
          label: "伤病或运动限制",
          step: "health",
        },
      ],
    },
    nutrition: {
      ready: false,
      missingFields: [
        {
          path: "basic.displayName",
          label: "昵称",
          step: "basic",
        },
        {
          path: "basic.birthDate",
          label: "出生日期",
          step: "basic",
        },
        {
          path: "basic.sex",
          label: "性别",
          step: "basic",
        },
        {
          path: "basic.heightCm",
          label: "身高",
          step: "basic",
        },
        {
          path: "basic.weightKg",
          label: "当前体重",
          step: "basic",
        },
        {
          path: "goal.primaryGoal",
          label: "主要目标",
          step: "goal",
        },
        {
          path: "training.activityLevel",
          label: "日常活动水平",
          step: "training",
        },
        {
          path: "diet.dietType",
          label: "饮食类型",
          step: "diet",
        },
        {
          path: "diet.mealsPerDay",
          label: "每日餐次",
          step: "diet",
        },
        {
          path: "diet.allergies",
          label: "过敏情况",
          step: "diet",
        },
        {
          path: "health.status",
          label: "伤病或运动限制",
          step: "health",
        },
      ],
    },
  },
  warnings: [],
};
export const namedProfile: components["schemas"]["ProfileView"] = {
  studentId: "00000000-0000-4000-8000-000000000051",
  relationshipId: null,
  revision: 1,
  resumeStep: "basic",
  basic: {
    displayName: "小林",
    birthDate: null,
    sex: null,
    heightCm: null,
    weightKg: null,
    bodyFatPercent: null,
    waistCm: null,
    hipCm: null,
    chestCm: null,
  },
  goal: {
    primaryGoal: null,
    targetWeightKg: null,
    deadline: null,
    otherGoals: null,
  },
  training: {
    experience: null,
    daysPerWeek: null,
    sessionMinutes: null,
    location: null,
    activityLevel: null,
    availableDays: null,
    equipment: null,
    preferences: null,
  },
  diet: {
    dietType: null,
    mealsPerDay: null,
    allergies: null,
    allergyDetails: null,
    restrictions: null,
    preferences: null,
    cooking: null,
    budget: null,
  },
  health: {
    status: null,
    details: null,
    precautions: null,
  },
  latestMeasurements: {},
  completion: {
    completed: 1,
    required: 15,
    percent: 6.7,
    byStep: {
      basic: {
        completed: 1,
        required: 5,
        percent: 20.0,
      },
      goal: {
        completed: 0,
        required: 1,
        percent: 0.0,
      },
      training: {
        completed: 0,
        required: 5,
        percent: 0.0,
      },
      diet: {
        completed: 0,
        required: 3,
        percent: 0.0,
      },
      health: {
        completed: 0,
        required: 1,
        percent: 0.0,
      },
    },
  },
  readiness: {
    training: {
      ready: false,
      missingFields: [
        {
          path: "basic.birthDate",
          label: "出生日期",
          step: "basic",
        },
        {
          path: "basic.sex",
          label: "性别",
          step: "basic",
        },
        {
          path: "basic.heightCm",
          label: "身高",
          step: "basic",
        },
        {
          path: "basic.weightKg",
          label: "当前体重",
          step: "basic",
        },
        {
          path: "goal.primaryGoal",
          label: "主要目标",
          step: "goal",
        },
        {
          path: "training.experience",
          label: "训练经验",
          step: "training",
        },
        {
          path: "training.daysPerWeek",
          label: "每周可练天数",
          step: "training",
        },
        {
          path: "training.sessionMinutes",
          label: "单次时长",
          step: "training",
        },
        {
          path: "training.location",
          label: "训练场所",
          step: "training",
        },
        {
          path: "training.activityLevel",
          label: "日常活动水平",
          step: "training",
        },
        {
          path: "health.status",
          label: "伤病或运动限制",
          step: "health",
        },
      ],
    },
    nutrition: {
      ready: false,
      missingFields: [
        {
          path: "basic.birthDate",
          label: "出生日期",
          step: "basic",
        },
        {
          path: "basic.sex",
          label: "性别",
          step: "basic",
        },
        {
          path: "basic.heightCm",
          label: "身高",
          step: "basic",
        },
        {
          path: "basic.weightKg",
          label: "当前体重",
          step: "basic",
        },
        {
          path: "goal.primaryGoal",
          label: "主要目标",
          step: "goal",
        },
        {
          path: "training.activityLevel",
          label: "日常活动水平",
          step: "training",
        },
        {
          path: "diet.dietType",
          label: "饮食类型",
          step: "diet",
        },
        {
          path: "diet.mealsPerDay",
          label: "每日餐次",
          step: "diet",
        },
        {
          path: "diet.allergies",
          label: "过敏情况",
          step: "diet",
        },
        {
          path: "health.status",
          label: "伤病或运动限制",
          step: "health",
        },
      ],
    },
  },
  warnings: [],
};
export const trainingProfile: components["schemas"]["ProfileView"] = {
  studentId: "00000000-0000-4000-8000-000000000051",
  relationshipId: null,
  revision: 1,
  resumeStep: "diet",
  basic: {
    displayName: "小林",
    birthDate: "2000-01-01",
    sex: "female",
    heightCm: 168.0,
    weightKg: 80.0,
    bodyFatPercent: null,
    waistCm: null,
    hipCm: null,
    chestCm: null,
  },
  goal: {
    primaryGoal: "改善体能",
    targetWeightKg: null,
    deadline: null,
    otherGoals: null,
  },
  training: {
    experience: "beginner",
    daysPerWeek: 3,
    sessionMinutes: 45,
    location: "家中",
    activityLevel: "light",
    availableDays: null,
    equipment: null,
    preferences: null,
  },
  diet: {
    dietType: null,
    mealsPerDay: null,
    allergies: null,
    allergyDetails: null,
    restrictions: null,
    preferences: null,
    cooking: null,
    budget: null,
  },
  health: {
    status: "none",
    details: null,
    precautions: null,
  },
  latestMeasurements: {
    weight_kg: {
      id: "00000000-0000-4000-8000-000000000080",
      value: 80.0,
      measuredAt: "2026-12-21T00:00:00Z",
    },
  },
  completion: {
    completed: 12,
    required: 15,
    percent: 80.0,
    byStep: {
      basic: {
        completed: 5,
        required: 5,
        percent: 100.0,
      },
      goal: {
        completed: 1,
        required: 1,
        percent: 100.0,
      },
      training: {
        completed: 5,
        required: 5,
        percent: 100.0,
      },
      diet: {
        completed: 0,
        required: 3,
        percent: 0.0,
      },
      health: {
        completed: 1,
        required: 1,
        percent: 100.0,
      },
    },
  },
  readiness: {
    training: {
      ready: true,
      missingFields: [],
    },
    nutrition: {
      ready: false,
      missingFields: [
        {
          path: "diet.dietType",
          label: "饮食类型",
          step: "diet",
        },
        {
          path: "diet.mealsPerDay",
          label: "每日餐次",
          step: "diet",
        },
        {
          path: "diet.allergies",
          label: "过敏情况",
          step: "diet",
        },
      ],
    },
  },
  warnings: [],
};
export const completeProfile: components["schemas"]["ProfileView"] = {
  studentId: "00000000-0000-4000-8000-000000000051",
  relationshipId: null,
  revision: 2,
  resumeStep: "diet",
  basic: {
    displayName: "小林",
    birthDate: "2000-01-01",
    sex: "female",
    heightCm: 168.0,
    weightKg: 80.0,
    bodyFatPercent: null,
    waistCm: null,
    hipCm: null,
    chestCm: null,
  },
  goal: {
    primaryGoal: "改善体能",
    targetWeightKg: null,
    deadline: null,
    otherGoals: null,
  },
  training: {
    experience: "beginner",
    daysPerWeek: 3,
    sessionMinutes: 45,
    location: "家中",
    activityLevel: "light",
    availableDays: null,
    equipment: null,
    preferences: null,
  },
  diet: {
    dietType: "普通饮食",
    mealsPerDay: 3,
    allergies: "none",
    allergyDetails: null,
    restrictions: null,
    preferences: null,
    cooking: null,
    budget: null,
  },
  health: {
    status: "none",
    details: null,
    precautions: null,
  },
  latestMeasurements: {
    weight_kg: {
      id: "00000000-0000-4000-8000-000000000080",
      value: 80.0,
      measuredAt: "2026-12-21T00:00:00Z",
    },
  },
  completion: {
    completed: 15,
    required: 15,
    percent: 100.0,
    byStep: {
      basic: {
        completed: 5,
        required: 5,
        percent: 100.0,
      },
      goal: {
        completed: 1,
        required: 1,
        percent: 100.0,
      },
      training: {
        completed: 5,
        required: 5,
        percent: 100.0,
      },
      diet: {
        completed: 3,
        required: 3,
        percent: 100.0,
      },
      health: {
        completed: 1,
        required: 1,
        percent: 100.0,
      },
    },
  },
  readiness: {
    training: {
      ready: true,
      missingFields: [],
    },
    nutrition: {
      ready: true,
      missingFields: [],
    },
  },
  warnings: [],
};
