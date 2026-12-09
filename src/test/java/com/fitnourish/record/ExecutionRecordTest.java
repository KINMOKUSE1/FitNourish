package com.fitnourish.record;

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

class ExecutionRecordTest extends ApiTestBase {

    private int recordCount(String studentToken) throws Exception {
        return mapper.readTree(mvc.perform(get("/api/student/records").header("Authorization", studentToken))
                .andReturn().getResponse().getContentAsString()).get("records").size();
    }

    @Test
    @DisplayName("AC-06-01 提交训练完成情况，保存结构化组数与快照")
    void ac0601_submitTrainingStructured() throws Exception {
        String student = bearer("t001");
        String body = mvc.perform(post("/api/student/records/training")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"planId\":\"P-001\",\"completedSets\":2,\"feeling\":\"偏累\",\"recordDate\":\"2026-11-12\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("TRAINING"))
                .andExpect(jsonPath("$.planId").value("P-001"))
                .andExpect(jsonPath("$.requiredSets").value(3))
                .andExpect(jsonPath("$.completedSets").value(2))
                .andExpect(jsonPath("$.feeling").value("偏累"))
                .andExpect(jsonPath("$.planSnapshot").value("哑铃卧推 3组×10次 12kg"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(body).get("id").asText();

        mvc.perform(get("/api/records/" + id).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completedSets").value(2));
        String coach = bearer("c001");
        String list = mvc.perform(get("/api/coach/students/T-001/records").header("Authorization", coach))
                .andReturn().getResponse().getContentAsString();
        assertThat(list).contains(id).contains("偏累");
    }

    @Test
    @DisplayName("AC-06-02 提交餐食文字记录，无照片/热量字段")
    void ac0602_submitMealTextOnly() throws Exception {
        String student = bearer("t001");
        String body = mvc.perform(post("/api/student/records/meal")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"adviceId\":\"N-002\",\"mealTime\":\"午餐\",\"text\":\"鸡胸肉、米饭、青菜\",\"recordDate\":\"2026-11-12\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("MEAL"))
                .andExpect(jsonPath("$.mealTime").value("午餐"))
                .andExpect(jsonPath("$.mealText").value("鸡胸肉、米饭、青菜"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("photo").doesNotContain("calorie").doesNotContain("kcal");

        String coach = bearer("c001");
        String list = mvc.perform(get("/api/coach/students/T-001/records").header("Authorization", coach))
                .andReturn().getResponse().getContentAsString();
        assertThat(list).contains("鸡胸肉、米饭、青菜");
    }

    @Test
    @DisplayName("AC-06-03 提交体重记录，重复查询一致")
    void ac0603_submitWeight() throws Exception {
        String student = bearer("t001");
        String body = mvc.perform(post("/api/student/records/weight")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"date\":\"2026-11-12\",\"weightKg\":63.0}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("WEIGHT"))
                .andExpect(jsonPath("$.recordDate").value("2026-11-12"))
                .andExpect(jsonPath("$.weightKg").value(63.0))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(body).get("id").asText();

        String first = mvc.perform(get("/api/student/records").header("Authorization", student))
                .andReturn().getResponse().getContentAsString();
        String second = mvc.perform(get("/api/student/records").header("Authorization", student))
                .andReturn().getResponse().getContentAsString();
        JsonNode firstRecords = mapper.readTree(first).get("records");
        JsonNode secondRecords = mapper.readTree(second).get("records");
        assertThat(firstRecords.size()).isEqualTo(secondRecords.size());
        boolean found = false;
        for (JsonNode record : firstRecords) {
            if (id.equals(record.get("id").asText())) {
                found = true;
                assertThat(record.get("weightKg").asDouble()).isEqualTo(63.0);
            }
        }
        assertThat(found).isTrue();

        String coach = bearer("c001");
        String list = mvc.perform(get("/api/coach/students/T-001/records").header("Authorization", coach))
                .andReturn().getResponse().getContentAsString();
        assertThat(list).contains(id);
    }

    @Test
    @DisplayName("AC-06-04 针对草稿提交被拒且不泄露草稿内容")
    void ac0604_draftTargetRejected() throws Exception {
        String student = bearer("t001");
        int before = recordCount(student);
        String body = mvc.perform(post("/api/student/records/training")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"planId\":\"D-001\",\"completedSets\":2,\"feeling\":\"正常\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("未发布")))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("哑铃卧推").doesNotContain("ai-stub");
        assertThat(recordCount(student)).isEqualTo(before);
    }

    @Test
    @DisplayName("AC-06-05 学员不能代他人提交")
    void ac0605_studentCannotSubmitAsOther() throws Exception {
        String student = bearer("t001");
        int before = recordCount(student);
        mvc.perform(post("/api/student/records/training")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":\"T-002\",\"planId\":\"P-001\",\"completedSets\":2,\"feeling\":\"正常\"}"))
                .andExpect(status().isForbidden());
        assertThat(recordCount(student)).isEqualTo(before);
    }

    @Test
    @DisplayName("AC-06-06 非负责教练不能查看记录")
    void ac0606_unrelatedCoachCannotView() throws Exception {
        String coach = bearer("c002");
        String body = mvc.perform(get("/api/records/R-001").header("Authorization", coach))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("偏累").doesNotContain("completedSets").doesNotContain("62.5");
    }

    @Test
    @DisplayName("AC-06-07 必填缺失拒绝且无记录")
    void ac0607_missingFieldsRejected() throws Exception {
        String student = bearer("t001");
        int before = recordCount(student);
        mvc.perform(post("/api/student/records/training")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"completedSets\":2,\"feeling\":\"正常\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("未选择")));
        mvc.perform(post("/api/student/records/meal")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"adviceId\":\"N-002\",\"mealTime\":\"\",\"text\":\"\"}"))
                .andExpect(status().isBadRequest());
        assertThat(recordCount(student)).isEqualTo(before);
    }

    @Test
    @DisplayName("AC-06-08 新计划不改变旧记录快照")
    void ac0608_newPlanKeepsOldRecord() throws Exception {
        String coach = bearer("c001");
        String created = mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-11-24\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":4,\"reps\":8,\"weightKg\":10}]}"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(created).get("id").asText();
        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isOk());

        String student = bearer("t001");
        mvc.perform(get("/api/records/R-001").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requiredSets").value(3))
                .andExpect(jsonPath("$.completedSets").value(2))
                .andExpect(jsonPath("$.planSnapshot").value("哑铃卧推 3组×10次 12kg"))
                .andExpect(jsonPath("$.feeling").value("偏累"));
    }

    @Test
    @DisplayName("AC-06-09 教练查看负责学员三类记录")
    void ac0609_coachViewsThreeTypes() throws Exception {
        String coach = bearer("c001");
        String body = mvc.perform(get("/api/coach/students/T-001/records").header("Authorization", coach))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode records = mapper.readTree(body).get("records");
        boolean training = false, meal = false, weight = false;
        for (JsonNode record : records) {
            assertThat(record.get("studentId").asText()).isEqualTo("T-001");
            String type = record.get("type").asText();
            if ("TRAINING".equals(type)) training = true;
            if ("MEAL".equals(type)) meal = true;
            if ("WEIGHT".equals(type)) weight = true;
        }
        assertThat(training).isTrue();
        assertThat(meal).isTrue();
        assertThat(weight).isTrue();
        assertThat(body).contains("R-001").contains("M-001").contains("W-001");
    }
}
