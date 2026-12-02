package com.fitnourish.aidraft;

import com.fitnourish.auth.SessionStore;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * T05 验收测试 — AC-04-01 / AC-04-04（替身样例，非真实 AI 验收）。
 * S01/S04 门禁未过：用固定替身验证"生成→draft→字段齐全→学员不可见"与失败路径，
 * 不声称真实 AI 生成或端到端通过。
 */
@SpringBootTest
@AutoConfigureMockMvc
class AiTrainingDraftTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SessionStore sessions;

    private String token(String username, String role) {
        return "Bearer " + sessions.create(username, role);
    }

    /** AC-04-01 Then: 生成结果保存为 draft、五字段齐全、无 published */
    @Test
    @DisplayName("AC-04-01: 替身生成训练草稿为 draft 且字段齐全")
    void ac0401_generateDraftWithAllFields() throws Exception {
        String body = mockMvc.perform(post("/api/coach/training-drafts/generate")
                        .header("Authorization", token("C-001", "教练"))
                        .contentType("application/json")
                        .content("{\"student\":\"T-001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("draft"))
                .andExpect(jsonPath("$.date").exists())
                .andExpect(jsonPath("$.exercise").exists())
                .andExpect(jsonPath("$.sets").exists())
                .andExpect(jsonPath("$.reps").exists())
                .andExpect(jsonPath("$.suggestedWeight").exists())
                .andReturn().getResponse().getContentAsString();

        org.assertj.core.api.Assertions.assertThat(body).doesNotContain("published");
    }

    /** AC-04-01: 学员不可见草稿、不可触发生成（AC-04-02） */
    @Test
    @DisplayName("AC-04-01/02: 学员查草稿 404、触发生成 403")
    void ac0401_studentCannotSeeOrTrigger() throws Exception {
        String draftId = mockMvc.perform(post("/api/coach/training-drafts/generate")
                        .header("Authorization", token("C-001", "教练"))
                        .contentType("application/json")
                        .content("{\"student\":\"T-001\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String id = new com.fasterxml.jackson.databind.ObjectMapper().readTree(draftId).get("id").asText();

        mockMvc.perform(get("/api/training-drafts/" + id)
                        .header("Authorization", token("T-001", "学员")))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/coach/training-drafts/generate")
                        .header("Authorization", token("T-001", "学员"))
                        .contentType("application/json")
                        .content("{\"student\":\"T-001\"}"))
                .andExpect(status().isForbidden());
    }

    /** AC-04-04 Then: 失败提示明确、不产草稿、人工入口可用、不描述为成功 */
    @Test
    @DisplayName("AC-04-04: AI 失败不产草稿且人工入口可用")
    void ac0404_failurePath() throws Exception {
        mockMvc.perform(post("/api/coach/training-drafts/generate-fail")
                        .header("Authorization", token("C-001", "教练"))
                        .contentType("application/json")
                        .content("{\"student\":\"T-001\"}"))
                .andExpect(status().isGatewayTimeout())
                .andExpect(jsonPath("$.draftCreated").value(false))
                .andExpect(jsonPath("$.manualEntryAvailable").value(true))
                .andExpect(jsonPath("$.manualEntryUrl").exists());
    }
}
