package com.fitnourish.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 人工路径完整演示：档案 → 人工训练计划 → 发布 → 学员执行 → 提问 → 教练反馈
 * → 进度聚合 → 下一周期。全程不调用 AI，验证主流程不依赖真实 AI。
 */
class DemoWalkthroughTest extends ApiTestBase {

    @Test
    @DisplayName("人工路径完整演示可跑通")
    void manualPathCompletesFullDemo() throws Exception {
        String admin = bearer("a001");
        String coach = bearer("c001");
        String student = bearer("t001");

        mvc.perform(put("/api/profile/me")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"增肌\",\"experience\":\"初级\",\"sessionsPerWeek\":3,\"equipment\":\"哑铃\"}"))
                .andExpect(status().isNoContent());

        String plan = mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-12-07\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.source").value("manual"))
                .andReturn().getResponse().getContentAsString();
        String planId = mapper.readTree(plan).get("id").asText();
        mvc.perform(post("/api/coach/plans/" + planId + "/publish").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("published"));

        mvc.perform(get("/api/student/plans/" + planId).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].sets").value(3));

        String record = mvc.perform(post("/api/student/records/training")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"planId\":\"" + planId + "\",\"completedSets\":3,\"feeling\":\"状态不错\",\"recordDate\":\"2026-12-08\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.requiredSets").value(3))
                .andExpect(jsonPath("$.completedSets").value(3))
                .andReturn().getResponse().getContentAsString();
        String recordId = mapper.readTree(record).get("id").asText();

        String question = mvc.perform(post("/api/student/records/" + recordId + "/questions")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"下次可以加重量吗？\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String questionId = mapper.readTree(question).get("id").asText();

        mvc.perform(post("/api/coach/questions/" + questionId + "/reply")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"保持动作质量，下周期加 1kg\"}"))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/student/progress?planId=" + planId).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completionRate").value(100))
                .andExpect(jsonPath("$.requiredSets").value(3))
                .andExpect(jsonPath("$.completedSets").value(3));

        String next = mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-12-14\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":4,\"reps\":8,\"weightKg\":13}]}"))
                .andReturn().getResponse().getContentAsString();
        String nextId = mapper.readTree(next).get("id").asText();
        mvc.perform(post("/api/coach/plans/" + nextId + "/publish").header("Authorization", coach))
                .andExpect(status().isOk());

        mvc.perform(get("/api/records/" + recordId).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planId").value(planId))
                .andExpect(jsonPath("$.planSnapshot").value("哑铃卧推 3组×10次 12kg"));

        String plans = mvc.perform(get("/api/student/plans").header("Authorization", student))
                .andReturn().getResponse().getContentAsString();
        assertThat(plans).contains(planId).contains(nextId);
    }
}
