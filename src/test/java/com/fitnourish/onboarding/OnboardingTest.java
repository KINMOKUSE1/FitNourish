package com.fitnourish.onboarding;

import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OnboardingTest extends ApiTestBase {

    @Test
    @DisplayName("AC-PRO-01 引导填档四项、身体测量与阶段目标可持久化并查回")
    void acPro01_onboardingPersistsAll() throws Exception {
        String student = bearer("t002");
        mvc.perform(post("/api/student/onboarding")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"增肌\",\"experience\":\"初级\",\"sessionsPerWeek\":3,\"equipment\":\"哑铃\"," +
                                "\"measurement\":{\"weightKg\":60.5,\"heightCm\":170,\"bodyFatPct\":18.5,\"measuredDate\":\"2026-12-10\"}," +
                                "\"stageGoal\":{\"goalText\":\"12周增加3组力量\",\"targetDate\":\"2027-03-01\"}}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.profile.goal").value("增肌"))
                .andExpect(jsonPath("$.measurements.length()").value(1))
                .andExpect(jsonPath("$.goals.length()").value(1));

        mvc.perform(get("/api/student/measurements").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.measurements[0].weightKg").value(60.5));
        mvc.perform(get("/api/student/goals").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goals[0].goalText").value("12周增加3组力量"));
    }

    @Test
    @DisplayName("AC-PRO-01 缺字段提交返回 400 且不写半条档案")
    void acPro01_missingFieldRejected() throws Exception {
        String student = bearer("t002");
        mvc.perform(post("/api/student/onboarding")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"增肌\",\"measurement\":{\"weightKg\":60.5}}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION"));
        mvc.perform(get("/api/student/measurements").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.measurements.length()").value(0));
    }

    @Test
    @DisplayName("AC-PRO-02 负责教练可见档案与目标，非负责教练 403")
    void acPro02_coachVisibility() throws Exception {
        String student = bearer("t001");
        mvc.perform(post("/api/student/measurements")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"weightKg\":62.2,\"heightCm\":172,\"measuredDate\":\"2026-12-12\"}"))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/student/goals")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goalText\":\"三个月完成12次训练\",\"targetDate\":\"2027-03-12\"}"))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/coach/students/T-001/onboarding").header("Authorization", bearer("c001")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.goal").value("增肌"))
                .andExpect(jsonPath("$.measurements[0].weightKg").value(62.2))
                .andExpect(jsonPath("$.goals[0].goalText").value("三个月完成12次训练"));
        mvc.perform(get("/api/coach/students/T-001/goals").header("Authorization", bearer("c002")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/coach/students/T-001/onboarding").header("Authorization", bearer("a001")))
                .andExpect(status().isForbidden());
    }
}
