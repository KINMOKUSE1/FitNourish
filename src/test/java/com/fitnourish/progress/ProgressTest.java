package com.fitnourish.progress;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ProgressTest extends ApiTestBase {

    @Test
    @DisplayName("AC-08-01 训练完成率按真实记录计算为 67%")
    void ac0801_completion67Percent() throws Exception {
        String student = bearer("t001");
        mvc.perform(get("/api/student/progress?planId=P-001").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completionRate").value(67))
                .andExpect(jsonPath("$.requiredSets").value(3))
                .andExpect(jsonPath("$.completedSets").value(2));

        String coach = bearer("c001");
        mvc.perform(get("/api/coach/students/T-001/progress?planId=P-001").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completionRate").value(67))
                .andExpect(jsonPath("$.requiredSets").value(3))
                .andExpect(jsonPath("$.completedSets").value(2));
    }

    @Test
    @DisplayName("AC-08-02 体重变化按日期首末计算 +1.0kg")
    void ac0802_weightChangePlusOne() throws Exception {
        String student = bearer("t001");
        mvc.perform(get("/api/student/progress?planId=P-001").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.weight.start").value(61.5))
                .andExpect(jsonPath("$.weight.end").value(62.5))
                .andExpect(jsonPath("$.weight.change").value(1.0))
                .andExpect(jsonPath("$.weight.message").doesNotExist());

        String coach = bearer("c001");
        mvc.perform(get("/api/coach/students/T-001/progress").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.weight.start").value(61.5))
                .andExpect(jsonPath("$.weight.end").value(62.5));
    }

    @Test
    @DisplayName("AC-08-03 历史计划、记录与反馈按版本可追溯")
    void ac0803_historyByVersion() throws Exception {
        String student = bearer("t001");
        String body = mvc.perform(get("/api/student/progress?planId=P-001").header("Authorization", student))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode history = mapper.readTree(body).get("history");
        boolean found = false;
        for (JsonNode entry : history) {
            JsonNode plan = entry.get("plan");
            if ("P-001".equals(plan.get("id").asText())) {
                found = true;
                assertThat(plan.get("items").get(0).get("exerciseName").asText()).isEqualTo("哑铃卧推");
                assertThat(entry.get("records").get(0).get("id").asText()).isEqualTo("R-001");
                assertThat(entry.get("questions").get(0).get("id").asText()).isEqualTo("Q-001");
                assertThat(entry.get("questions").get(0).get("feedbacks").get(0).get("id").asText()).isEqualTo("F-001");
            }
        }
        assertThat(found).isTrue();
    }

    @Test
    @DisplayName("AC-08-04 学员查看他人进度被拒")
    void ac0804_studentCannotViewOther() throws Exception {
        String student = bearer("t001");
        String body = mvc.perform(get("/api/student/progress?studentId=T-002").header("Authorization", student))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("completionRate").doesNotContain("61.5");

        mvc.perform(get("/api/coach/students/T-002/progress").header("Authorization", student))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("AC-08-05 非负责教练查看进度被拒")
    void ac0805_unrelatedCoachForbidden() throws Exception {
        String coach = bearer("c002");
        String body = mvc.perform(get("/api/coach/students/T-001/progress").header("Authorization", coach))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("completionRate").doesNotContain("61.5").doesNotContain("P-001");
    }

    @Test
    @DisplayName("AC-08-06 无执行记录/体重不足显示提示而非 0 或异常")
    void ac0806_insufficientData() throws Exception {
        String admin = bearer("a001");
        mvc.perform(post("/api/admin/relationships")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"coachId\":\"C-001\",\"studentId\":\"T-002\"}"))
                .andExpect(status().isCreated());

        String coach = bearer("c001");
        String plan = mvc.perform(post("/api/coach/students/T-002/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-12-01\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]}"))
                .andReturn().getResponse().getContentAsString();
        String planId = mapper.readTree(plan).get("id").asText();
        mvc.perform(post("/api/coach/plans/" + planId + "/publish").header("Authorization", coach))
                .andExpect(status().isOk());

        String student = bearer("t002");
        mvc.perform(post("/api/student/records/weight")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"date\":\"2026-12-01\",\"weightKg\":60.0}"))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/student/progress?planId=" + planId).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completionRate").doesNotExist())
                .andExpect(jsonPath("$.completionMessage").value("暂无执行记录"))
                .andExpect(jsonPath("$.weight.message").value("数据不足"))
                .andExpect(jsonPath("$.weight.change").doesNotExist());
    }

    @Test
    @DisplayName("AC-08-07 新周期不改写 P-001 完成率")
    void ac0807_newCycleKeepsRate() throws Exception {
        String coach = bearer("c001");
        String next = mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-11-24\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":4,\"reps\":8,\"weightKg\":10}]}"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(next).get("id").asText();
        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isOk());

        String student = bearer("t001");
        mvc.perform(post("/api/student/records/training")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"planId\":\"" + id + "\",\"completedSets\":4,\"feeling\":\"正常\"}"))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/student/progress?planId=P-001").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completionRate").value(67))
                .andExpect(jsonPath("$.requiredSets").value(3))
                .andExpect(jsonPath("$.completedSets").value(2));
    }

    @Test
    @DisplayName("AC-08-08 管理员查看进度被拒")
    void ac0808_adminForbidden() throws Exception {
        String admin = bearer("a001");
        String body = mvc.perform(get("/api/student/progress").header("Authorization", admin))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("completionRate").doesNotContain("61.5");
    }

    @Test
    @DisplayName("AC-08-09 教练查看与学员一致且不含他人")
    void ac0809_coachViewsConsistent() throws Exception {
        String student = bearer("t001");
        String coach = bearer("c001");
        JsonNode studentBody = mapper.readTree(mvc.perform(get("/api/student/progress?planId=P-001")
                        .header("Authorization", student))
                .andReturn().getResponse().getContentAsString());
        JsonNode coachBody = mapper.readTree(mvc.perform(get("/api/coach/students/T-001/progress?planId=P-001")
                        .header("Authorization", coach))
                .andReturn().getResponse().getContentAsString());
        assertThat(coachBody.get("completionRate").asInt()).isEqualTo(studentBody.get("completionRate").asInt());
        assertThat(coachBody.get("weight").get("change").asDouble())
                .isEqualTo(studentBody.get("weight").get("change").asDouble());
        assertThat(coachBody.get("history").size()).isEqualTo(studentBody.get("history").size());
        assertThat(coachBody.get("studentId").asText()).isEqualTo("T-001");
    }
}
