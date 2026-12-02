package com.fitnourish.ainutrition;

import com.fitnourish.auth.SessionStore;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** T09 验收测试 — AC-05-02 / AC-05-04（替身样例，非真实 AI 验收）。 */
@SpringBootTest
@AutoConfigureMockMvc
class AiNutritionDraftTest {

    @Autowired MockMvc mockMvc;
    @Autowired SessionStore sessions;
    @Autowired AiNutritionDraftStore store;

    @Test
    @DisplayName("AC-05-02: 生成草稿N-001状态draft、三字段、无published、source=ai-stub")
    void ac0502_generatesDraft() throws Exception {
        String coach = sessions.create("C-001", "教练");
        String body = mockMvc.perform(post("/api/nutrition/ai-drafts")
                        .header("Authorization", "Bearer " + coach)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains("N-001");
        assertThat(body).contains("draft");
        assertThat(body).contains("goal");
        assertThat(body).contains("body");
        assertThat(body).contains("mealExample");
        assertThat(body).contains("ai-stub");
        assertThat(body).contains("\"published\":false");
    }

    @Test
    @DisplayName("AC-05-02: 学员触发生成被拒，零调用零写入")
    void ac0502_studentRejected() throws Exception {
        String student = sessions.create("T-001", "学员");
        String body = mockMvc.perform(post("/api/nutrition/ai-drafts")
                        .header("Authorization", "Bearer " + student)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains("aiCalls\":0");
        assertThat(body).contains("draftCreated\":false");
        assertThat(store.count()).isZero();
    }

    @Test
    @DisplayName("AC-05-04: 失败返回明确提示、不产草稿、人工入口可用、非真实成功")
    void ac0504_failureFallsBackToManual() throws Exception {
        String coach = sessions.create("C-001", "教练");
        int before = store.count();

        String body = mockMvc.perform(post("/api/nutrition/ai-drafts")
                        .header("Authorization", "Bearer " + coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"simulateFailure\":\"true\"}"))
                .andExpect(status().isGatewayTimeout())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains("\"success\":false");
        assertThat(body).contains("draftCreated\":false");
        assertThat(body).contains("manualEntryAvailable\":true");
        assertThat(body).contains("realGeneration\":false");
        assertThat(store.count()).isEqualTo(before); // 失败不产草稿
    }
}
