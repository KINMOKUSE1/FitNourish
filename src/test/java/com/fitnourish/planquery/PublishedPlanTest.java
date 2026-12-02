package com.fitnourish.planquery;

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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * T07 验收测试 — AC-03-05。
 * 断言来自 spec/module-03-fitness-training.md 第 5 节 AC-03-05 原文。
 */
@SpringBootTest
@AutoConfigureMockMvc
class PublishedPlanTest {

    @Autowired MockMvc mockMvc;
    @Autowired SessionStore sessions;

    private String studentToken() {
        return sessions.create("T-001", "学员");
    }

    @Test
    @DisplayName("AC-03-05: 学员列表只见 P-001，不含草稿 D-001 字段")
    void ac0305_studentSeesOnlyPublishedPlan() throws Exception {
        String body = mockMvc.perform(get("/api/training/plans")
                        .header("Authorization", "Bearer " + studentToken()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains("P-001");
        assertThat(body).doesNotContain("D-001");
        assertThat(body).doesNotContain("draft");
    }

    @Test
    @DisplayName("AC-03-05: 绕过界面直访草稿 D-001 被拒且无字段泄露")
    void ac0305_directDraftAccessRejected() throws Exception {
        String body = mockMvc.perform(get("/api/training/plans/D-001")
                        .header("Authorization", "Bearer " + studentToken()))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).doesNotContain("ACT-001");
        assertThat(body).doesNotContain("D-001");
        assertThat(body).doesNotContain("sets");
        assertThat(body).doesNotContain("reps");
    }

    @Test
    @DisplayName("AC-03-05 回归: 学员只见本人计划，未见 T-002 的 P-002")
    void ac0305_studentSeesOnlyOwnPlans() throws Exception {
        String body = mockMvc.perform(get("/api/training/plans")
                        .header("Authorization", "Bearer " + studentToken()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).doesNotContain("P-002");
    }
}
