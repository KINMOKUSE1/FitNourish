package com.fitnourish.plan;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PlanTest extends ApiTestBase {

    private String createPlan(String coach, String dateJson, String itemsJson) throws Exception {
        String body = "{\"trainingDate\":" + dateJson + ",\"items\":" + itemsJson + "}";
        String response = mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return mapper.readTree(response).get("id").asText();
    }

    private JsonNode planInHistory(String coach, String id) throws Exception {
        JsonNode plans = mapper.readTree(mvc.perform(get("/api/coach/students/T-001/plans")
                        .header("Authorization", coach))
                .andReturn().getResponse().getContentAsString()).get("plans");
        for (JsonNode plan : plans) if (id.equals(plan.get("id").asText())) return plan;
        return null;
    }

    @Test
    @DisplayName("AC-03-01 手动编排并发布，学员查询五字段一致")
    void ac0301_manualPublishFiveFields() throws Exception {
        String coach = bearer("c001");
        String id = createPlan(coach, "\"2026-11-21\"",
                "[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]");
        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("published"))
                .andExpect(jsonPath("$.confirmedBy").value("C-001"))
                .andExpect(jsonPath("$.confirmedAt").exists());

        String student = bearer("t001");
        mvc.perform(get("/api/student/plans/" + id).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trainingDate").value("2026-11-21"))
                .andExpect(jsonPath("$.items[0].exerciseId").value("ACT-001"))
                .andExpect(jsonPath("$.items[0].sets").value(3))
                .andExpect(jsonPath("$.items[0].reps").value(10))
                .andExpect(jsonPath("$.items[0].weightKg").value(12));
    }

    @Test
    @DisplayName("AC-03-02 训练日期为空拒绝发布")
    void ac0302_missingTrainingDateRejected() throws Exception {
        String coach = bearer("c001");
        String id = createPlan(coach, "null",
                "[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]");
        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("训练日期")));
        assertThat(planInHistory(coach, id).get("status").asText()).isEqualTo("draft");

        String student = bearer("t001");
        String list = mvc.perform(get("/api/student/plans").header("Authorization", student))
                .andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain(id);
    }

    @Test
    @DisplayName("AC-03-03 空计划拒绝发布")
    void ac0303_emptyPlanRejected() throws Exception {
        String coach = bearer("c001");
        String id = createPlan(coach, "\"2026-11-21\"", "[]");
        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("无动作条目")));
        assertThat(planInHistory(coach, id).get("status").asText()).isEqualTo("draft");
    }

    @Test
    @DisplayName("AC-03-04 非负责教练发布被拒且无状态变化")
    void ac0304_unrelatedCoachCannotPublish() throws Exception {
        String owner = bearer("c001");
        String id = createPlan(owner, "\"2026-11-21\"",
                "[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]");
        String other = bearer("c002");
        String body = mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", other))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("哑铃卧推").doesNotContain(id);
        assertThat(planInHistory(owner, id).get("status").asText()).isEqualTo("draft");
    }

    @Test
    @DisplayName("AC-03-05 学员不可见草稿，直访返回 403")
    void ac0305_studentCannotSeeDraft() throws Exception {
        String student = bearer("t001");
        String list = mvc.perform(get("/api/student/plans").header("Authorization", student))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(list).contains("P-001").doesNotContain("D-001");

        String direct = mvc.perform(get("/api/student/plans/D-001").header("Authorization", student))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(direct).doesNotContain("ai-stub").doesNotContain("哑铃卧推");
    }

    @Test
    @DisplayName("AC-03-06 下一周期不覆盖历史计划与记录")
    void ac0306_newCycleDoesNotOverwriteHistory() throws Exception {
        String coach = bearer("c001");
        String next = createPlan(coach, "\"2026-11-23\"",
                "[{\"exerciseId\":\"ACT-001\",\"sets\":4,\"reps\":8,\"weightKg\":10}]");
        mvc.perform(post("/api/coach/plans/" + next + "/publish").header("Authorization", coach))
                .andExpect(status().isOk());

        String student = bearer("t001");
        mvc.perform(get("/api/student/plans/P-001").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].sets").value(3))
                .andExpect(jsonPath("$.items[0].reps").value(10));
        mvc.perform(get("/api/student/plans/" + next).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].sets").value(4))
                .andExpect(jsonPath("$.items[0].reps").value(8));

        mvc.perform(get("/api/records/R-001").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planId").value("P-001"))
                .andExpect(jsonPath("$.planSnapshot").value("哑铃卧推 3组×10次 12kg"))
                .andExpect(jsonPath("$.feeling").value("偏累"));
    }

    @Test
    @DisplayName("AC-03-07 引用停用动作拒绝发布")
    void ac0307_disabledExerciseRejected() throws Exception {
        String coach = bearer("c001");
        String id = createPlan(coach, "\"2026-11-21\"",
                "[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]");

        String admin = bearer("a001");
        mvc.perform(patch("/api/admin/catalog/exercises/ACT-001/status")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":false}"))
                .andExpect(status().isOk());

        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("ACT-001")));
        assertThat(planInHistory(coach, id).get("status").asText()).isEqualTo("draft");
    }

    @Test
    @DisplayName("AC-03-08 教练查历史计划及对应执行记录")
    void ac0308_coachHistoryWithRecords() throws Exception {
        String coach = bearer("c001");
        String history = mvc.perform(get("/api/coach/students/T-001/plans").header("Authorization", coach))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode plans = mapper.readTree(history).get("plans");
        JsonNode p001 = null;
        for (JsonNode plan : plans) if ("P-001".equals(plan.get("id").asText())) p001 = plan;
        assertThat(p001).isNotNull();
        assertThat(p001.get("items").get(0).get("exerciseName").asText()).isEqualTo("哑铃卧推");
        assertThat(p001.get("items").get(0).get("sets").asInt()).isEqualTo(3);
        assertThat(p001.get("records").size()).isEqualTo(1);
        assertThat(p001.get("records").get(0).get("id").asText()).isEqualTo("R-001");
    }

    @Test
    @DisplayName("发布一致性/回滚: 校验失败不产生 published 半成品")
    void publishValidationFailureLeavesNoPartialPublishedVersion() throws Exception {
        String coach = bearer("c001");
        String id = createPlan(coach, "\"2026-11-21\"",
                "[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]");

        String admin = bearer("a001");
        mvc.perform(patch("/api/admin/catalog/exercises/ACT-001/status")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":false}"))
                .andExpect(status().isOk());

        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isUnprocessableEntity());

        JsonNode plan = planInHistory(coach, id);
        assertThat(plan.get("status").asText()).isEqualTo("draft");
        assertThat(plan.get("confirmedBy").isNull()).isTrue();
        assertThat(plan.get("confirmedAt").isNull()).isTrue();

        String student = bearer("t001");
        String list = mvc.perform(get("/api/student/plans").header("Authorization", student))
                .andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain(id);
    }
}
