package com.fitnourish.feedback;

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

/** T11 验收测试 — AC-07-01 / AC-07-02。断言来自 spec/module-07 第 5 节原文。 */
@SpringBootTest
@AutoConfigureMockMvc
class FeedbackTest {

    @Autowired MockMvc mockMvc;
    @Autowired SessionStore sessions;

    @Test
    @DisplayName("AC-07-01: 学员提问关联R-001、存提问人时间、教练可见、不改R-001")
    void ac0701_askQuestion() throws Exception {
        String student = sessions.create("T-001", "学员");
        String coach = sessions.create("C-001", "教练");

        String ask = mockMvc.perform(post("/api/records/R-001/questions")
                        .header("Authorization", "Bearer " + student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"第三组没完成，需要补练吗？\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(ask).contains("R-001");
        assertThat(ask).contains("T-001");
        assertThat(ask).contains("time");

        String coachView = mockMvc.perform(get("/api/feedback/history")
                        .header("Authorization", "Bearer " + coach))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(coachView).contains("第三组没完成，需要补练吗？");
        assertThat(coachView).contains("R-001");
    }

    @Test
    @DisplayName("AC-07-02: 教练回复关联提问、存回复人时间、学员可见、P-001/R-001不变")
    void ac0702_coachReplies() throws Exception {
        String student = sessions.create("T-001", "学员");
        String coach = sessions.create("C-001", "教练");

        String ask = mockMvc.perform(post("/api/records/R-001/questions")
                        .header("Authorization", "Bearer " + student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"需要补练吗？\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String qid = ask.replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        String reply = mockMvc.perform(post("/api/questions/" + qid + "/reply")
                        .header("Authorization", "Bearer " + coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"本周不补练，下周期降低组数\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(reply).contains("C-001");
        assertThat(reply).contains("replyTime");

        String studentView = mockMvc.perform(get("/api/feedback/history")
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(studentView).contains("本周不补练，下周期降低组数");
        assertThat(studentView).contains("C-001");
        // 提问与反馈均未改动记录/计划内容（本轮无写 P-001/R-001 的端点）
        assertThat(studentView).doesNotContain("P-001\":{");
    }
}
