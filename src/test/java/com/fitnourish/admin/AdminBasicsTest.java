package com.fitnourish.admin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminBasicsTest extends ApiTestBase {

    @Test
    @DisplayName("AC-09-01 创建账号并指定角色")
    void ac0901_createAccountWithRole() throws Exception {
        String admin = bearer("a001");
        String response = mvc.perform(post("/api/admin/accounts")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"c009\",\"password\":\"demo1234\",\"role\":\"教练\",\"displayName\":\"新教练\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("教练"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(response).get("id").asText();

        String coach = bearer("c009");
        mvc.perform(get("/api/auth/me").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountId").value(id))
                .andExpect(jsonPath("$.role").value("教练"));
        mvc.perform(get("/api/admin/accounts").header("Authorization", coach))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/records/R-001").header("Authorization", coach))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("AC-09-02 角色变更即时生效，旧权限不再生效")
    void ac0902_roleChangeEffectiveImmediately() throws Exception {
        String user = bearer("u001");
        String admin = bearer("a001");
        mvc.perform(patch("/api/admin/accounts/U-001/role")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"教练\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("教练"));

        mvc.perform(get("/api/admin/accounts").header("Authorization", user))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/auth/me").header("Authorization", user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("教练"));
    }

    @Test
    @DisplayName("AC-09-03 停用再启用账号，数据保留")
    void ac0903_disableThenEnableAccount() throws Exception {
        String oldToken = bearer("t002");
        String admin = bearer("a001");
        mvc.perform(patch("/api/admin/accounts/T-002/status")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":false}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/auth/me").header("Authorization", oldToken))
                .andExpect(status().isUnauthorized());

        mvc.perform(patch("/api/admin/accounts/T-002/status")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":true}"))
                .andExpect(status().isOk());
        // 即使重新启用，停用前的旧 token 也不恢复
        mvc.perform(get("/api/auth/me").header("Authorization", oldToken))
                .andExpect(status().isUnauthorized());

        String t002 = bearer("t002");
        mvc.perform(get("/api/profile/me").header("Authorization", t002))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goal").value("减脂"));
    }

    @Test
    @DisplayName("AC-09-04 新增公共动作后教练可选")
    void ac0904_addExerciseVisibleToCoach() throws Exception {
        String admin = bearer("a001");
        mvc.perform(post("/api/admin/catalog/exercises")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"哑铃划船\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("哑铃划船"))
                .andExpect(jsonPath("$.enabled").value(true));

        String coach = bearer("c001");
        String catalog = mvc.perform(get("/api/catalog/exercises").header("Authorization", coach))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(catalog).contains("哑铃划船");
    }

    @Test
    @DisplayName("AC-09-05 停用动作阻止草稿发布，已发布历史仍可查")
    void ac0905_disableExerciseBlocksPublishKeepsHistory() throws Exception {
        String coach = bearer("c001");
        String draft = mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-11-20\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(draft).get("id").asText();

        String admin = bearer("a001");
        mvc.perform(patch("/api/admin/catalog/exercises/ACT-001/status")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false));

        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("ACT-001")));

        String student = bearer("t001");
        mvc.perform(get("/api/student/plans/P-001").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].exerciseName").value("哑铃卧推"))
                .andExpect(jsonPath("$.items[0].sets").value(3));
    }

    @Test
    @DisplayName("AC-09-06 非管理员访问管理功能被拒且无数据变化")
    void ac0906_nonAdminForbidden() throws Exception {
        String admin = bearer("a001");
        int before = mapper.readTree(mvc.perform(get("/api/admin/accounts").header("Authorization", admin))
                .andReturn().getResponse().getContentAsString()).get("accounts").size();

        String coach = bearer("c001");
        String student = bearer("t001");
        mvc.perform(post("/api/admin/accounts").header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"hack\",\"password\":\"x\",\"role\":\"管理员\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/catalog/exercises").header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"越权动作\"}"))
                .andExpect(status().isForbidden());

        int after = mapper.readTree(mvc.perform(get("/api/admin/accounts").header("Authorization", admin))
                .andReturn().getResponse().getContentAsString()).get("accounts").size();
        assertThat(after).isEqualTo(before);
        String catalog = mvc.perform(get("/api/catalog/exercises").header("Authorization", coach))
                .andReturn().getResponse().getContentAsString();
        assertThat(catalog).doesNotContain("越权动作");
    }

    @Test
    @DisplayName("AC-09-07 动作重名/空名被拒")
    void ac0907_duplicateOrBlankExerciseRejected() throws Exception {
        String admin = bearer("a001");
        mvc.perform(post("/api/admin/catalog/exercises")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"哑铃卧推\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("名称已存在")));
        mvc.perform(post("/api/admin/catalog/exercises")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"  \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("名称不能为空")));
    }

    @Test
    @DisplayName("AC-09-08 管理权不覆盖私人数据，停用动作历史仍完整")
    void ac0908_adminCannotReadPrivateOrHistory() throws Exception {
        String admin = bearer("a001");
        mvc.perform(get("/api/records/R-001").header("Authorization", admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/records/R-001/feedback").header("Authorization", admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/student/progress").header("Authorization", admin))
                .andExpect(status().isForbidden());

        mvc.perform(patch("/api/admin/catalog/exercises/ACT-001/status")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":false}"))
                .andExpect(status().isOk());

        String coach = bearer("c001");
        String history = mvc.perform(get("/api/coach/students/T-001/plans").header("Authorization", coach))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(history).contains("P-001").contains("哑铃卧推").contains("\"sets\":3");
    }

    @Test
    @DisplayName("AC-09-09 管理员不得代教练发布")
    void ac0909_adminCannotPublish() throws Exception {
        String admin = bearer("a001");
        mvc.perform(post("/api/coach/plans/D-001/publish").header("Authorization", admin))
                .andExpect(status().isForbidden());

        String coach = bearer("c001");
        JsonNode plans = mapper.readTree(mvc.perform(get("/api/coach/students/T-001/plans").header("Authorization", coach))
                .andReturn().getResponse().getContentAsString()).get("plans");
        for (JsonNode plan : plans) {
            if ("D-001".equals(plan.get("id").asText())) {
                assertThat(plan.get("status").asText()).isEqualTo("draft");
            }
        }
    }
}
