package com.fitnourish.record;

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

/** T10 验收测试 — AC-06-01 / AC-06-02。断言来自 spec/module-06 第 5 节原文。 */
@SpringBootTest
@AutoConfigureMockMvc
class ExecutionRecordTest {

    @Autowired MockMvc mockMvc;
    @Autowired SessionStore sessions;

    @Test
    @DisplayName("AC-06-01: 训练记录关联P-001、要求3完成2结构化字段、含当时动作组次、双方可查")
    void ac0601_trainingRecord() throws Exception {
        String student = sessions.create("T-001", "学员");
        String coach = sessions.create("C-001", "教练");

        String submit = mockMvc.perform(post("/api/records/training")
                        .header("Authorization", "Bearer " + student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"planId\":\"P-001\",\"requiredSets\":3,\"completedSets\":2,\"feeling\":\"偏累\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(submit).contains("requiredSets\":3");
        assertThat(submit).contains("completedSets\":2");

        // 学员可见
        String studentView = mockMvc.perform(get("/api/records/execution")
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(studentView).contains("P-001");
        assertThat(studentView).contains("ACT-001");
        assertThat(studentView).contains("requiredSets\":3");
        assertThat(studentView).contains("completedSets\":2");
        assertThat(studentView).contains("偏累");

        // 教练可见
        String coachView = mockMvc.perform(get("/api/records/execution")
                        .header("Authorization", "Bearer " + coach))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(coachView).contains("P-001");
        assertThat(coachView).contains("completedSets\":2");
    }

    @Test
    @DisplayName("AC-06-02: 餐食记录含餐次与文字，不含照片字段或热量数值")
    void ac0602_mealRecord() throws Exception {
        String student = sessions.create("T-001", "学员");
        String coach = sessions.create("C-001", "教练");

        String submit = mockMvc.perform(post("/api/records/meal")
                        .header("Authorization", "Bearer " + student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"adviceId\":\"N-002\",\"mealTime\":\"午餐\",\"text\":\"鸡胸肉、米饭、青菜\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(submit).contains("午餐");
        assertThat(submit).contains("鸡胸肉、米饭、青菜");

        String coachView = mockMvc.perform(get("/api/records/execution")
                        .header("Authorization", "Bearer " + coach))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(coachView).contains("午餐");
        assertThat(coachView).contains("鸡胸肉、米饭、青菜");
        assertThat(coachView).doesNotContain("photo");
        assertThat(coachView).doesNotContain("calorie");
        assertThat(coachView).doesNotContain("kcal");
    }
}
