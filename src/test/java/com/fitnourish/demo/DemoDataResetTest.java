package com.fitnourish.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DemoDataResetTest extends ApiTestBase {

    @Autowired
    private DemoDataSeeder seeder;

    @Test
    @DisplayName("演示数据播种幂等，不重复")
    void seed_idempotent() {
        Map<String, Object> before = seeder.counts();
        seeder.seedIfEmpty();
        seeder.seedIfEmpty();
        Map<String, Object> after = seeder.counts();
        assertThat(after).isEqualTo(before);
        assertThat(after.get("accounts")).isEqualTo(6L);
        assertThat(after.get("plans")).isEqualTo(2L);
        assertThat(after.get("nutrition")).isEqualTo(2L);
    }

    @Test
    @DisplayName("管理员重置恢复到虚构演示数据")
    void reset_restores_fictional_dataset() throws Exception {
        String admin = bearer("a001");
        mvc.perform(post("/api/admin/demo/reset").header("Authorization", admin))
                .andExpect(status().isOk());

        String accounts = mvc.perform(get("/api/admin/accounts").header("Authorization", admin))
                .andReturn().getResponse().getContentAsString();
        assertThat(accounts).contains("T-001").contains("C-001").contains("A-001").contains("林小测");

        String student = bearer("t001");
        mvc.perform(get("/api/student/plans").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.plans[0].id").value("P-001"));
        mvc.perform(get("/api/student/nutrition").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.nutrition[0].id").value("N-002"));

        String coach = bearer("c001");
        mvc.perform(get("/api/coach/students/T-001/plans").header("Authorization", coach))
                .andExpect(status().isOk());
        String catalog = mvc.perform(get("/api/catalog/exercises").header("Authorization", coach))
                .andReturn().getResponse().getContentAsString();
        assertThat(catalog).contains("ACT-001").contains("哑铃卧推");

        JsonNode counts = mapper.readTree(mvc.perform(post("/api/admin/demo/reset").header("Authorization", admin))
                .andReturn().getResponse().getContentAsString());
        assertThat(counts.get("accounts").asLong()).isEqualTo(6L);
        assertThat(counts.get("relationships").asLong()).isEqualTo(1L);
    }

    @Test
    @DisplayName("重置仅管理员可用")
    void reset_admin_only() throws Exception {
        Map<String, Object> before = seeder.counts();
        String student = bearer("t001");
        mvc.perform(post("/api/admin/demo/reset").header("Authorization", student))
                .andExpect(status().isForbidden());
        assertThat(seeder.counts()).isEqualTo(before);
    }
}
