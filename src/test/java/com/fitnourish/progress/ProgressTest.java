package com.fitnourish.progress;

import com.fitnourish.auth.SessionStore;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** T12 验收测试 — AC-08-01 / AC-08-02（+ AC-08-03 只读历史）。断言来自 spec/module-08 第 5 节。 */
@SpringBootTest
@AutoConfigureMockMvc
class ProgressTest {

    @Autowired MockMvc mockMvc;
    @Autowired SessionStore sessions;

    @Test
    @DisplayName("AC-08-01: 完成率2÷3=67%，展示要求3完成2，学员教练结果一致")
    void ac0801_completionRate() throws Exception {
        String student = sessions.create("T-001", "学员");
        String coach = sessions.create("C-001", "教练");

        String studentView = mockMvc.perform(get("/api/progress/completion/P-001")
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(studentView).contains("\"rate\":67");
        assertThat(studentView).contains("requiredSets\":3");
        assertThat(studentView).contains("completedSets\":2");

        String coachView = mockMvc.perform(get("/api/progress/completion/P-001")
                        .header("Authorization", "Bearer " + coach))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(coachView).contains("\"rate\":67");
    }

    @Test
    @DisplayName("AC-08-02: 体重按日期首末61.5→62.5显示+1.0kg，双方一致")
    void ac0802_weightChange() throws Exception {
        String student = sessions.create("T-001", "学员");
        String coach = sessions.create("C-001", "教练");

        String studentView = mockMvc.perform(get("/api/progress/weight-change")
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(studentView).contains("61.5");
        assertThat(studentView).contains("62.5");
        assertThat(studentView).contains("\"change\":1.0");

        String coachView = mockMvc.perform(get("/api/progress/weight-change")
                        .header("Authorization", "Bearer " + coach))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(coachView).contains("\"change\":1.0");
    }

    @Test
    @DisplayName("AC-08-03回归: 历史按版本组织，P-002不改P-001组次，只读")
    void ac0803_historyImmutable() throws Exception {
        String student = sessions.create("T-001", "学员");
        String body = mockMvc.perform(get("/api/progress/history")
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();

        assertThat(body).contains("P-001");
        assertThat(body).contains("P-002");
        // P-001 仍是 3 组 10 次，未被新周期 P-002 的 4 组 8 次覆盖
        assertThat(body).contains("\"sets\":3");
        assertThat(body).contains("\"reps\":10");
    }
}
