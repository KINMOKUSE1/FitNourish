package com.fitnourish.mvp2record;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RecordIdempotencyTest extends ApiTestBase {

    @Autowired
    private PlanDueScanRepository scans;

    @Test
    @DisplayName("AC-REC-01/02 逐组执行与按餐记录提交，requiredSets 服务端汇总且重复提交幂等")
    void acRec01_02_submitAndIdempotency() throws Exception {
        String student = bearer("t001");
        String trainingBody = "{\"planId\":\"P-001\",\"completedSets\":2,\"feeling\":\"正常\",\"recordDate\":\"2026-12-15\"}";
        String first = mvc.perform(post("/api/student/records/training-idempotent")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON).content(trainingBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.requiredSets").value(3))
                .andExpect(jsonPath("$.completedSets").value(2))
                .andReturn().getResponse().getContentAsString();
        String recordId = mapper.readTree(first).get("id").asText();

        int before = mapper.readTree(mvc.perform(get("/api/student/records").header("Authorization", student))
                .andReturn().getResponse().getContentAsString()).get("records").size();
        String repeat = mvc.perform(post("/api/student/records/training-idempotent")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON).content(trainingBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(recordId))
                .andExpect(jsonPath("$.idempotentReplay").value(true))
                .andReturn().getResponse().getContentAsString();
        assertThat(mapper.readTree(repeat).get("completedSets").asInt()).isEqualTo(2);
        int after = mapper.readTree(mvc.perform(get("/api/student/records").header("Authorization", student))
                .andReturn().getResponse().getContentAsString()).get("records").size();
        assertThat(after).isEqualTo(before);

        String mealBody = "{\"adviceId\":\"N-002\",\"mealTime\":\"午餐\",\"text\":\"鸡胸肉、米饭\",\"recordDate\":\"2026-12-15\"}";
        String mealFirst = mvc.perform(post("/api/student/records/meal-idempotent")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON).content(mealBody))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String mealRepeat = mvc.perform(post("/api/student/records/meal-idempotent")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON).content(mealBody))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(mapper.readTree(mealRepeat).get("id").asText())
                .isEqualTo(mapper.readTree(mealFirst).get("id").asText());
    }

    @Test
    @DisplayName("AC-REC-02 定时计划到期扫描按 plan_id + scan_date 幂等")
    void acRec02_dueScanIdempotent() throws Exception {
        String admin = bearer("a001");
        String first = mvc.perform(post("/api/admin/scans/due-plans")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"scanDate\":\"2026-11-09\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scanned").value(1))
                .andExpect(jsonPath("$.skipped").value(0))
                .andReturn().getResponse().getContentAsString();
        JsonNode firstNode = mapper.readTree(first);
        assertThat(firstNode.get("results").get(0).get("planId").asText()).isEqualTo("P-001");
        assertThat(scans.count()).isEqualTo(1);

        mvc.perform(post("/api/admin/scans/due-plans")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"scanDate\":\"2026-11-09\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scanned").value(0))
                .andExpect(jsonPath("$.skipped").value(1));
        assertThat(scans.count()).isEqualTo(1);

        mvc.perform(get("/api/admin/scans/due-plans").header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scans.length()").value(1));
    }

    @Test
    @DisplayName("AC-REC-01 无负责关系提交被拒")
    void acRec01_noActiveRelationshipRejected() throws Exception {
        mvc.perform(post("/api/student/records/training-idempotent")
                        .header("Authorization", bearer("t002"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"planId\":\"P-001\",\"completedSets\":2,\"feeling\":\"正常\",\"recordDate\":\"2026-12-15\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/scans/due-plans")
                        .header("Authorization", bearer("t001"))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
    }
}
