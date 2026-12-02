package com.fitnourish.nutrition;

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

/** T08 验收测试 — AC-05-01 / AC-05-03。断言来自 spec/module-05 第 5 节原文。 */
@SpringBootTest
@AutoConfigureMockMvc
class ManualNutritionTest {

    @Autowired MockMvc mockMvc;
    @Autowired SessionStore sessions;
    @Autowired NutritionStore store;

    @Test
    @DisplayName("AC-05-01: 人工填写→确认发布→状态published+确认人时间，全程无AI调用")
    void ac0501_manualPublish() throws Exception {
        String coach = sessions.create("C-001", "教练");
        String draft = mockMvc.perform(post("/api/nutrition/drafts")
                        .header("Authorization", "Bearer " + coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"每日蛋白质摄入充足\",\"body\":\"保证优质蛋白\",\"mealExample\":\"鸡胸肉、鸡蛋\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(draft).contains("draft");

        String id = draft.replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");
        String pub = mockMvc.perform(post("/api/nutrition/drafts/" + id + "/publish")
                        .header("Authorization", "Bearer " + coach))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(pub).contains("published");
        assertThat(pub).contains("C-001");
        assertThat(pub).contains("confirmedAt");
        assertThat(store.aiRequestCount()).isZero(); // 人工路径零 AI 调用
    }

    @Test
    @DisplayName("AC-05-03: 学员列表只见N-002，不含草稿N-001字段")
    void ac0503_studentSeesOnlyPublished() throws Exception {
        String student = sessions.create("T-001", "学员");
        String body = mockMvc.perform(get("/api/nutrition/advice")
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains("N-002");
        assertThat(body).doesNotContain("N-001");
        assertThat(body).doesNotContain("草稿正文");
        assertThat(body).doesNotContain("草稿目标");
    }

    @Test
    @DisplayName("AC-05-03: 直访草稿N-001被拒且无目标/正文泄露")
    void ac0503_directDraftRejected() throws Exception {
        String student = sessions.create("T-001", "学员");
        String body = mockMvc.perform(get("/api/nutrition/advice/N-001")
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).doesNotContain("草稿正文");
        assertThat(body).doesNotContain("草稿目标");
        assertThat(body).doesNotContain("goal");
        assertThat(body).doesNotContain("body");
    }
}
