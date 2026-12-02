package com.fitnourish.admin;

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
 * T02 验收测试 — AC-09-01 / AC-09-04 + AC-09-06 权限回归。
 * 断言逐条来自 spec/module-09-admin-basics.md 第 5 节。
 *
 * 会话为测试 Given 前置：通过 SessionStore.create 建立真实会话取 token，
 * 被测功能是账号/动作端点本身，不依赖会话建立的链路。
 */
@SpringBootTest
@AutoConfigureMockMvc
class AdminAccountsTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SessionStore sessions;

    private String adminToken() {
        return "Bearer " + sessions.create("A-001", "管理员");
    }
    private String studentToken() {
        return "Bearer " + sessions.create("T-001", "学员");
    }

    /** AC-09-01 Then: 账号被保存且角色为"教练" */
    @Test
    @DisplayName("AC-09-01: 管理员创建账号并指定教练角色")
    void ac0901_createAccountWithCoachRole() throws Exception {
        mockMvc.perform(post("/api/admin/accounts")
                        .header("Authorization", adminToken())
                        .contentType("application/json")
                        .content("{\"username\":\"C-NEW\",\"role\":\"教练\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("教练"));

        mockMvc.perform(get("/api/admin/accounts/C-NEW")
                        .header("Authorization", adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("C-NEW"))
                .andExpect(jsonPath("$.role").value("教练"));
    }

    /** AC-09-04 Then: 动作出现在公共动作列表 */
    @Test
    @DisplayName("AC-09-04: 管理员新增动作并出现在列表")
    void ac0904_addExerciseAppearsInCatalog() throws Exception {
        mockMvc.perform(post("/api/admin/catalog/exercises")
                        .header("Authorization", adminToken())
                        .contentType("application/json")
                        .content("{\"name\":\"哑铃划船\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true));

        mockMvc.perform(get("/api/catalog/exercises"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.exercises").value(org.hamcrest.Matchers.hasItem("哑铃划船")));
    }

    /** AC-09-06 权限回归: 非管理员请求被拒且无数据变化 */
    @Test
    @DisplayName("AC-09-06: 学员直请求创建账号被拒")
    void ac0906_nonAdminRejected() throws Exception {
        mockMvc.perform(post("/api/admin/accounts")
                        .header("Authorization", studentToken())
                        .contentType("application/json")
                        .content("{\"username\":\"C-BAD\",\"role\":\"教练\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/accounts/C-BAD")
                        .header("Authorization", adminToken()))
                .andExpect(status().isNotFound());
    }
}
