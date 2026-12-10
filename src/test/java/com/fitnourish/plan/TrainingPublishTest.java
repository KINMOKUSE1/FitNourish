package com.fitnourish.plan;

import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 原 T06 验收测试迁移到统一契约：真实登录 token + 真实指导关系。
 * 保留 AC-03-01、AC-04-05 与“学员不能发布”三条原有用例。
 */
class TrainingPublishTest extends ApiTestBase {

    @Test
    @DisplayName("AC-03-01: 人工五字段发布并学员查询一致")
    void ac0301_manualPublish() throws Exception {
        String coach = bearer("c001");
        String draft = mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-11-09\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("draft"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(draft).get("id").asText();

        mvc.perform(post("/api/coach/plans/" + id + "/publish")
                        .header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("published"))
                .andExpect(jsonPath("$.confirmedBy").value("C-001"))
                .andExpect(jsonPath("$.confirmedAt").exists());

        String student = bearer("t001");
        mvc.perform(get("/api/student/plans").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plans[0].trainingDate").value("2026-11-09"))
                .andExpect(jsonPath("$.plans[0].items[0].exerciseId").value("ACT-001"))
                .andExpect(jsonPath("$.plans[0].items[0].sets").value(3))
                .andExpect(jsonPath("$.plans[0].items[0].reps").value(10))
                .andExpect(jsonPath("$.plans[0].items[0].weightKg").value(12));
    }

    @Test
    @DisplayName("AC-04-05: AI 草稿改组数后转人工并发布为修改版")
    void ac0405_editThenPublish() throws Exception {
        String coach = bearer("c001");
        String draft = mvc.perform(post("/api/coach/students/T-001/plans/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.source").value("ai-stub"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(draft).get("id").asText();

        mvc.perform(put("/api/coach/plans/" + id)
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":5,\"reps\":8,\"weightKg\":8}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].sets").value(5));

        // 模拟 AI 草稿不可直接发布（AC-04-09）；教练显式接管为人工内容后发布。
        mvc.perform(post("/api/coach/plans/" + id + "/adopt-as-manual")
                        .header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("manual"));

        mvc.perform(post("/api/coach/plans/" + id + "/publish")
                        .header("Authorization", coach))
                .andExpect(status().isOk());

        String student = bearer("t001");
        mvc.perform(get("/api/student/plans").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plans[0].items[0].sets").value(5));
    }

    @Test
    @DisplayName("权限回归: 学员发布被拒且草稿状态不变")
    void studentCannotPublish() throws Exception {
        String student = bearer("t001");
        mvc.perform(post("/api/coach/plans/D-001/publish")
                        .header("Authorization", student))
                .andExpect(status().isForbidden());

        String coach = bearer("c001");
        mvc.perform(get("/api/coach/students/T-001/plans").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plans[?(@.id=='D-001')].status").value("draft"));
    }
}
