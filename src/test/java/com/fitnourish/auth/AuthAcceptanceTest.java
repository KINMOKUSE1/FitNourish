package com.fitnourish.auth;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * T01 验收测试 — AC-01-01 / AC-01-02。
 * 断言逐条来自 spec/module-01-account-and-permission.md 第 5 节。
 * 本测试类在 S3 生成、S4 经人工确认断言，S5 实现后转绿。
 * S8 评审后 B1 用例改为使用 login 签发的真实会话 token，移除了实现侧的预置夹具。
 */
@SpringBootTest
@AutoConfigureMockMvc
class AuthAcceptanceTest {

    @Autowired
    private MockMvc mockMvc;

    // ------------------------------------------------------------------
    // AC-01-01 学员登录
    // Then 1: 建立已认证会话且会话角色为"学员"
    // ------------------------------------------------------------------
    @Test
    @DisplayName("AC-01-01 / 断言1: 正确凭据建立学员会话")
    void ac0101_correctCredentialsEstablishStudentSession() throws Exception {
        String sessionJson = mockMvc.perform(post("/api/auth/login")
                        .contentType("application/json")
                        .content("{\"username\":\"T-001\",\"password\":\"correct-password\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.role").value("学员"))
                .andReturn().getResponse().getContentAsString();

        assertThat(sessionJson).contains("T-001");
    }

    // ------------------------------------------------------------------
    // AC-01-01 Then 2 & 3: 只见学员入口，不出现教练或管理员入口
    // ------------------------------------------------------------------
    @Test
    @DisplayName("AC-01-01 / 断言2-3: 学员只见学员入口")
    void ac0101_studentSeesOnlyStudentEntries() throws Exception {
        // S8 整改：先用真实凭据登录，用服务端签发的 token 访问菜单，
        // 不再依赖实现侧预置夹具——否则 login 失效时本用例仍会通过。
        String session = mockMvc.perform(post("/api/auth/login")
                        .contentType("application/json")
                        .content("{\"username\":\"T-001\",\"password\":\"correct-password\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("学员"))
                .andReturn().getResponse().getHeader("Authorization");

        assertThat(session).isNotBlank();

        String entries = mockMvc.perform(get("/api/menu")
                        .header("Authorization", "Bearer " + session))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(entries).contains("学员");
        assertThat(entries).doesNotContain("教练");
        assertThat(entries).doesNotContain("管理员");
    }

    // ------------------------------------------------------------------
    // AC-01-02 退出后会话失效
    // Then: 绕过界面直请求自己的执行记录列表 → 服务端拒绝 + 无数据 + 引导登录
    // 不得放宽为 HTTP 200 空列表
    // ------------------------------------------------------------------
    @Test
    @DisplayName("AC-01-02: 退出后绕过界面直访被服务端拒绝")
    void ac0102_directRequestAfterLogoutIsRejectedByServer() throws Exception {
        String session = mockMvc.perform(post("/api/auth/login")
                        .contentType("application/json")
                        .content("{\"username\":\"T-001\",\"password\":\"correct-password\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getHeader("Authorization");

        mockMvc.perform(post("/api/auth/logout")
                        .header("Authorization", session))
                .andExpect(status().isOk());

        String body = mockMvc.perform(get("/api/records/execution")
                        .header("Authorization", session))
                .andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).doesNotContain("record");
        assertThat(body).contains("login");
    }
}
