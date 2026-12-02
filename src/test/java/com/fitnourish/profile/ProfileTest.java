package com.fitnourish.profile;

import com.fitnourish.auth.SessionStore;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * T03 验收测试 — AC-02-01 / AC-02-04。
 * 断言逐条来自 spec/module-02-profile-and-relationship.md 第 5 节。
 * 会话为 Given 前置（SessionStore.create），被测功能为档案端点本身。
 */
@SpringBootTest
@AutoConfigureMockMvc
class ProfileTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SessionStore sessions;

    private String token(String username, String role) {
        return "Bearer " + sessions.create(username, role);
    }

    /** AC-02-01 Then: 四项字段持久化、再次查看相同值、负责教练可见 */
    @Test
    @DisplayName("AC-02-01: 学员保存四项字段并可回读")
    void ac0201_studentSavesAndReadsProfile() throws Exception {
        mockMvc.perform(put("/api/profiles/me")
                        .header("Authorization", token("T-001", "学员"))
                        .contentType("application/json")
                        .content("{\"goal\":\"增肌\",\"experience\":\"初级\",\"sessionsPerWeek\":3,\"equipment\":\"哑铃\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/profiles/me")
                        .header("Authorization", token("T-001", "学员")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goal").value("增肌"))
                .andExpect(jsonPath("$.experience").value("初级"))
                .andExpect(jsonPath("$.sessionsPerWeek").value(3))
                .andExpect(jsonPath("$.equipment").value("哑铃"));

        // 负责教练 C-001 可见
        mockMvc.perform(get("/api/profiles/students/T-001")
                        .header("Authorization", token("C-001", "教练")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goal").value("增肌"));
    }

    /** AC-02-04 Then: 无关系教练被拒，且响应不含任何档案字段 */
    @Test
    @DisplayName("AC-02-04: 无关系教练直查档案被拒")
    void ac0204_nonResponsibleCoachRejected() throws Exception {
        String body = mockMvc.perform(get("/api/profiles/students/T-001")
                        .header("Authorization", token("C-002", "教练")))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();

        org.assertj.core.api.Assertions.assertThat(body).doesNotContain("增肌")
                .doesNotContain("初级").doesNotContain("哑铃").doesNotContain("sessionsPerWeek");
    }
}
