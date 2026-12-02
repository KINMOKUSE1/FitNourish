package com.fitnourish.plan;

import com.fitnourish.auth.SessionStore;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * T06 验收测试 — AC-03-01 / AC-04-05（样例验证，非 S03 版本门禁验收）。
 *
 * S03 发布与版本探针未执行：本测试验证"发布→不可变快照→学员查询→字段一致"，
 * 不声称并发双写、修订冲突或故障回滚通过。
 */
@SpringBootTest
@AutoConfigureMockMvc
class TrainingPublishTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SessionStore sessions;

    private String token(String username, String role) {
        return "Bearer " + sessions.create(username, role);
    }

    /** AC-03-01 Then: draft→published、记录确认人/时间、学员可查、五字段一致 */
    @Test
    @DisplayName("AC-03-01: 人工五字段发布并学员查询一致")
    void ac0301_manualPublish() throws Exception {
        String draft = mockMvc.perform(post("/api/coach/training-plans")
                        .header("Authorization", token("C-001", "教练"))
                        .contentType("application/json")
                        .content("{\"student\":\"T-001\",\"date\":\"2026-11-09\",\"exercise\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weight\":\"12kg\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("draft"))
                .andReturn().getResponse().getContentAsString();
        String id = new com.fasterxml.jackson.databind.ObjectMapper().readTree(draft).get("id").asText();

        mockMvc.perform(post("/api/coach/training-drafts/" + id + "/publish")
                        .header("Authorization", token("C-001", "教练")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("published"))
                .andExpect(jsonPath("$.confirmedBy").value("C-001"))
                .andExpect(jsonPath("$.confirmedAt").exists());

        mockMvc.perform(get("/api/student/training-plans")
                        .header("Authorization", token("T-001", "学员")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plans[0].date").value("2026-11-09"))
                .andExpect(jsonPath("$.plans[0].exercise").value("ACT-001"))
                .andExpect(jsonPath("$.plans[0].sets").value(3))
                .andExpect(jsonPath("$.plans[0].reps").value(10))
                .andExpect(jsonPath("$.plans[0].weight").value("12kg"));
    }

    /** AC-04-05 Then: 修改组数后发布的是修改版（组数=5） */
    @Test
    @DisplayName("AC-04-05: AI 草稿改组数后发布为修改版")
    void ac0405_editThenPublish() throws Exception {
        String draft = mockMvc.perform(post("/api/coach/training-plans")
                        .header("Authorization", token("C-001", "教练"))
                        .contentType("application/json")
                        .content("{\"student\":\"T-002\",\"date\":\"2026-11-10\",\"exercise\":\"ACT-002\",\"sets\":3,\"reps\":8,\"weight\":\"8kg\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String id = new com.fasterxml.jackson.databind.ObjectMapper().readTree(draft).get("id").asText();

        mockMvc.perform(put("/api/coach/training-drafts/" + id)
                        .header("Authorization", token("C-001", "教练"))
                        .contentType("application/json")
                        .content("{\"sets\":5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sets").value(5));

        mockMvc.perform(post("/api/coach/training-drafts/" + id + "/publish")
                        .header("Authorization", token("C-001", "教练")))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/student/training-plans")
                        .header("Authorization", token("T-002", "学员")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plans[0].sets").value(5));
    }

    /** 权限回归: 学员不能发布 */
    @Test
    @DisplayName("权限回归: 学员发布被拒")
    void studentCannotPublish() throws Exception {
        mockMvc.perform(post("/api/coach/training-drafts/D-any/publish")
                        .header("Authorization", token("T-001", "学员")))
                .andExpect(status().isForbidden());
    }
}
