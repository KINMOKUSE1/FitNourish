package com.fitnourish.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * AC-01-01 至 AC-01-08 逐条测试。
 * 全部使用真实登录 token，不使用会话夹具；越权/未认证断言同时检查零业务字段泄漏。
 */
class AuthAccountTest extends ApiTestBase {

    @Test
    @DisplayName("AC-01-01 学员登录建立学员会话")
    void ac0101_studentLoginSuccess() throws Exception {
        String response = mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"t001\",\"password\":\"demo1234\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountId").value("T-001"))
                .andExpect(jsonPath("$.role").value("学员"))
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        JsonNode body = mapper.readTree(response);
        String student = "Bearer " + body.get("token").asText();

        mvc.perform(get("/api/auth/me").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("学员"));

        // 学员不能进入教练/管理员入口
        mvc.perform(post("/api/coach/plans/D-001/publish").header("Authorization", student))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/accounts").header("Authorization", student))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("AC-01-02 退出后旧会话失效且不返回记录数据")
    void ac0102_logoutInvalidatesSession() throws Exception {
        String student = bearer("t001");
        mvc.perform(get("/api/student/records").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records").isArray());

        mvc.perform(post("/api/auth/logout").header("Authorization", student))
                .andExpect(status().isNoContent());

        String body = mvc.perform(get("/api/student/records").header("Authorization", student))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("R-001"))))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("偏累"))))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("records").doesNotContain("completedSets");
    }

    @Test
    @DisplayName("AC-01-03 账号不存在与密码错误的响应不可区分")
    void ac0103_wrongCredentials() throws Exception {
        String wrongPassword = mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"t001\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_INVALID"))
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("账号或密码错误")))
                .andReturn().getResponse().getContentAsString();

        String noSuchUser = mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"not-exist\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_INVALID"))
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("账号或密码错误")))
                .andReturn().getResponse().getContentAsString();

        JsonNode a = mapper.readTree(wrongPassword);
        JsonNode b = mapper.readTree(noSuchUser);
        assertThat(a.get("code").asText()).isEqualTo(b.get("code").asText());
        assertThat(a.get("error").asText()).isEqualTo(b.get("error").asText());
        assertThat(wrongPassword).doesNotContain("token");
    }

    @Test
    @DisplayName("AC-01-04 未认证直访计划编排返回 401 且不含计划/动作资料")
    void ac0104_unauthenticatedAccessDenied() throws Exception {
        String body = mvc.perform(get("/api/coach/students/T-001/plans"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("P-001")
                .doesNotContain("D-001")
                .doesNotContain("哑铃卧推")
                .doesNotContain("plans");
    }

    @Test
    @DisplayName("AC-01-05 学员越权发布被拒且计划状态不变")
    void ac0105_studentCannotPublish() throws Exception {
        String student = bearer("t001");
        String body = mvc.perform(post("/api/coach/plans/D-001/publish").header("Authorization", student))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("哑铃卧推").doesNotContain("D-001");

        String coach = bearer("c001");
        String history = mvc.perform(get("/api/coach/students/T-001/plans").header("Authorization", coach))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode plans = mapper.readTree(history).get("plans");
        boolean found = false;
        for (JsonNode plan : plans) {
            if ("D-001".equals(plan.get("id").asText())) {
                found = true;
                assertThat(plan.get("status").asText()).isEqualTo("draft");
            }
        }
        assertThat(found).isTrue();
    }

    @Test
    @DisplayName("AC-01-06 无关系教练读取档案/记录被拒且零字段")
    void ac0106_coachCannotAccessUnrelatedStudent() throws Exception {
        String coach = bearer("c002");
        String profile = mvc.perform(get("/api/profile/students/T-001").header("Authorization", coach))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(profile).doesNotContain("增肌").doesNotContain("初级")
                .doesNotContain("哑铃").doesNotContain("sessionsPerWeek");

        String records = mvc.perform(get("/api/coach/students/T-001/records").header("Authorization", coach))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(records).doesNotContain("偏累").doesNotContain("R-001").doesNotContain("completedSets");
    }

    @Test
    @DisplayName("AC-01-07 管理员读取私人记录/反馈被拒且无正文/体重")
    void ac0107_adminCannotReadPrivateRecord() throws Exception {
        String admin = bearer("a001");
        String record = mvc.perform(get("/api/records/R-001").header("Authorization", admin))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(record).doesNotContain("偏累").doesNotContain("62.5").doesNotContain("completedSets");

        String feedback = mvc.perform(get("/api/records/R-001/feedback").header("Authorization", admin))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(feedback).doesNotContain("补练").doesNotContain("第三组");
    }

    @Test
    @DisplayName("AC-01-08 停用账号不能登录且旧会话立即失效")
    void ac0108_disabledAccountCannotLogin() throws Exception {
        String oldSession = bearer("t002");
        String admin = bearer("a001");

        mvc.perform(patch("/api/admin/accounts/T-002/status")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false));

        mvc.perform(get("/api/auth/me").header("Authorization", oldSession))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));

        mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"t002\",\"password\":\"demo1234\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DISABLED"))
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("账号不可用")))
                .andExpect(jsonPath("$.token").doesNotExist());
    }
}
