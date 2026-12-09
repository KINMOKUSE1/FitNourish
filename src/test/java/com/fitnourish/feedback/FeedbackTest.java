package com.fitnourish.feedback;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FeedbackTest extends ApiTestBase {

    private JsonNode thread(String token, String recordId) throws Exception {
        return mapper.readTree(mvc.perform(get("/api/records/" + recordId + "/feedback")
                        .header("Authorization", token))
                .andReturn().getResponse().getContentAsString());
    }

    @Test
    @DisplayName("AC-07-01 学员围绕记录提问，教练可见")
    void ac0701_studentAsksOnRecord() throws Exception {
        String student = bearer("t001");
        String body = mvc.perform(post("/api/student/records/R-001/questions")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"第三组没完成，需要补练吗？\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.recordId").value("R-001"))
                .andExpect(jsonPath("$.studentId").value("T-001"))
                .andExpect(jsonPath("$.content").value("第三组没完成，需要补练吗？"))
                .andExpect(jsonPath("$.createdAt").exists())
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(body).get("id").asText();

        String coach = bearer("c001");
        assertThat(thread(coach, "R-001").toString()).contains(id);
        mvc.perform(get("/api/records/R-001").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.feeling").value("偏累"));
    }

    @Test
    @DisplayName("AC-07-02 教练回复，学员可见且计划/记录不变")
    void ac0702_coachReplies() throws Exception {
        String coach = bearer("c001");
        mvc.perform(post("/api/coach/questions/Q-001/reply")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"本周不补练，下周期降低组数\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.questionId").value("Q-001"))
                .andExpect(jsonPath("$.coachId").value("C-001"))
                .andExpect(jsonPath("$.content").value("本周不补练，下周期降低组数"))
                .andExpect(jsonPath("$.createdAt").exists());

        String student = bearer("t001");
        JsonNode t = thread(student, "R-001");
        assertThat(t.toString()).contains("本周不补练");
        mvc.perform(get("/api/student/plans/P-001").header("Authorization", student))
                .andExpect(jsonPath("$.items[0].sets").value(3));
        mvc.perform(get("/api/records/R-001").header("Authorization", student))
                .andExpect(jsonPath("$.feeling").value("偏累"));
    }

    @Test
    @DisplayName("AC-07-03 历史交流可追溯且不含他人")
    void ac0703_historyTraceable() throws Exception {
        String student = bearer("t001");
        mvc.perform(get("/api/student/feedback/history").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.threads[0].recordId").value("R-001"))
                .andExpect(jsonPath("$.threads[0].content").value("第三组没完成，需要补练吗？"))
                .andExpect(jsonPath("$.threads[0].feedbacks[0].content").value("本周不补练，下周期降低组数"))
                .andExpect(jsonPath("$.threads[0].createdAt").exists());
    }

    @Test
    @DisplayName("AC-07-04 其他学员不能查看交流")
    void ac0704_otherStudentForbidden() throws Exception {
        String other = bearer("t002");
        String body = mvc.perform(get("/api/records/R-001/feedback").header("Authorization", other))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("补练").doesNotContain("第三组");
    }

    @Test
    @DisplayName("AC-07-05 非负责教练不能回复")
    void ac0705_unrelatedCoachCannotReply() throws Exception {
        String other = bearer("c002");
        mvc.perform(post("/api/coach/questions/Q-001/reply")
                        .header("Authorization", other)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"越权回复\"}"))
                .andExpect(status().isForbidden());

        String coach = bearer("c001");
        JsonNode t = thread(coach, "R-001");
        assertThat(t.toString()).doesNotContain("越权回复");
    }

    @Test
    @DisplayName("AC-07-06 管理员不能查看私人交流")
    void ac0706_adminForbidden() throws Exception {
        String admin = bearer("a001");
        String body = mvc.perform(get("/api/records/R-001/feedback").header("Authorization", admin))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("补练").doesNotContain("第三组");
    }

    @Test
    @DisplayName("AC-07-07 空白内容被拒且无记录")
    void ac0707_blankContentRejected() throws Exception {
        String student = bearer("t001");
        mvc.perform(post("/api/student/records/R-001/questions")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("不能为空")));
        String coach = bearer("c001");
        mvc.perform(post("/api/coach/questions/Q-001/reply")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("AC-07-08 无效/他人记录提问被拒且不泄露存在性")
    void ac0708_invalidRecordRejected() throws Exception {
        String student = bearer("t001");
        mvc.perform(post("/api/student/records/R-999/questions")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"无效记录\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mvc.perform(post("/api/student/records/R-001/questions")
                        .header("Authorization", bearer("t002"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"他人记录\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    @DisplayName("AC-07-09 关系结束后不能新增，历史仍可查")
    void ac0709_endedRelationshipBlocksNew() throws Exception {
        String coach = bearer("c001");
        mvc.perform(post("/api/relationships/REL-001/end").header("Authorization", coach))
                .andExpect(status().isOk());

        String student = bearer("t001");
        mvc.perform(post("/api/student/records/R-001/questions")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"结束后提问\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RELATION_ENDED"));
        mvc.perform(post("/api/coach/questions/Q-001/reply")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"结束后回复\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RELATION_ENDED"));

        mvc.perform(get("/api/student/feedback/history").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.threads[0].feedbacks[0].content").value("本周不补练，下周期降低组数"));
        mvc.perform(get("/api/records/R-001/feedback").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questions[0].content").value("第三组没完成，需要补练吗？"));
    }
}
