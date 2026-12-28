package com.fitnourish.versioning;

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

class PlanVersionTest extends ApiTestBase {

    @Test
    @DisplayName("AC-VER-01/02 训练计划撤回幂等且历史版本不可变")
    void acVer01_withdrawTrainingIsIdempotentAndImmutable() throws Exception {
        String coach = bearer("c001");
        String first = mvc.perform(post("/api/coach/plans/P-001/withdraw").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("withdrawn"))
                .andExpect(jsonPath("$.withdrawnAt").exists())
                .andReturn().getResponse().getContentAsString();
        String withdrawnAt = mapper.readTree(first).get("withdrawnAt").asText();

        String second = mvc.perform(post("/api/coach/plans/P-001/withdraw").header("Authorization", coach))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(mapper.readTree(second).get("withdrawnAt").asText()).isEqualTo(withdrawnAt);

        mvc.perform(put("/api/coach/plans/P-001")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-12-20\"}"))
                .andExpect(status().isConflict());

        mvc.perform(get("/api/student/plans").header("Authorization", bearer("t001")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plans.length()").value(0));
        String versions = mvc.perform(get("/api/coach/students/T-001/plan-versions").header("Authorization", coach))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(findById(mapper.readTree(versions).get("trainingPlans"), "P-001").get("status").asText())
                .isEqualTo("withdrawn");
    }

    @Test
    @DisplayName("AC-VER-01/02 计划替换生成版本链且重复替换幂等")
    void acVer01_supersedeTrainingCreatesVersionChain() throws Exception {
        String coach = bearer("c001");
        String body = "{\"trainingDate\":\"2026-12-20\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":4,\"reps\":12,\"weightKg\":14}]}";
        String result = mvc.perform(post("/api/coach/plans/P-001/supersede")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.previous.status").value("superseded"))
                .andExpect(jsonPath("$.current.status").value("published"))
                .andReturn().getResponse().getContentAsString();
        JsonNode root = mapper.readTree(result);
        String newId = root.get("current").get("id").asText();
        assertThat(root.get("previous").get("supersededBy").asText()).isEqualTo(newId);
        assertThat(root.get("previous").get("items").get(0).get("sets").asInt()).isEqualTo(3);

        String repeat = mvc.perform(post("/api/coach/plans/P-001/supersede")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(mapper.readTree(repeat).get("current").get("id").asText()).isEqualTo(newId);
        assertThat(mapper.readTree(repeat).get("skipped").asBoolean()).isTrue();

        mvc.perform(get("/api/coach/students/T-001/plan-versions").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trainingPlans.length()").value(3));
    }

    @Test
    @DisplayName("AC-VER-01/02 饮食建议撤回与替换同样幂等")
    void acVer01_nutritionWithdrawAndSupersede() throws Exception {
        String coach = bearer("c001");
        String body = "{\"goal\":\"维持肌肉量\",\"body\":\"每日摄入优质蛋白\",\"mealExample\":\"鸡蛋、牛奶、鸡胸肉\"}";
        String result = mvc.perform(post("/api/coach/nutrition/N-002/supersede")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.previous.status").value("superseded"))
                .andExpect(jsonPath("$.current.status").value("published"))
                .andReturn().getResponse().getContentAsString();
        String newId = mapper.readTree(result).get("current").get("id").asText();
        mvc.perform(post("/api/coach/nutrition/" + newId + "/withdraw").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("withdrawn"));
        mvc.perform(post("/api/coach/nutrition/" + newId + "/withdraw").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("withdrawn"));
    }

    @Test
    @DisplayName("AC-VER-01/02 越权撤回/替换被拒，历史教练只读版本链")
    void acVer02_permissions() throws Exception {
        mvc.perform(post("/api/coach/plans/P-001/withdraw").header("Authorization", bearer("c002")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/coach/plans/P-001/withdraw").header("Authorization", bearer("a001")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/coach/plans/P-001/withdraw").header("Authorization", bearer("t001")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/coach/students/T-001/plan-versions").header("Authorization", bearer("c002")))
                .andExpect(status().isForbidden());
        String versions = mvc.perform(get("/api/student/plan-versions").header("Authorization", bearer("t001")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(findById(mapper.readTree(versions).get("trainingPlans"), "P-001").get("status").asText())
                .isEqualTo("published");
    }

    private static JsonNode findById(JsonNode array, String id) {
        for (JsonNode node : array) {
            if (id.equals(node.get("id").asText())) return node;
        }
        throw new AssertionError("not found: " + id);
    }
}
