package com.fitnourish.chat;

import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ChatTest extends ApiTestBase {

    @Test
    void recordQuestionsAndRepliesFollowContractAndVisibility() throws Exception {
        String student = bearer("t001");
        String coach = bearer("c001");
        String otherCoach = bearer("c002");
        String admin = bearer("a001");

        // 记录提问 + 教练回复，反馈历史按 BP-07 固定为 threads[].feedbacks[]
        mvc.perform(post("/api/student/records/R-001/questions")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"第二组动作要放慢吗？\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.content").value("第二组动作要放慢吗？"));
        String qid = json(mvc.perform(get("/api/student/feedback/history").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.threads[0].feedbacks[0].content").exists())
                .andReturn()).get("threads").get(0).get("id").asText();

        mvc.perform(post("/api/coach/questions/" + qid + "/reply")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"是的，放慢到3秒\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.questionId").value(qid));

        // 非负责教练越权回复 → 403；管理员读取私人交流 → 403
        mvc.perform(post("/api/coach/questions/" + qid + "/reply")
                        .header("Authorization", otherCoach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"越权\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/records/R-001/feedback").header("Authorization", admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/coach/students/T-001/feedback").header("Authorization", otherCoach))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/coach/students/T-001/feedback").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.threads[0].feedbacks[0].content").exists());
    }

    @Test
    void privateChatBetweenStudentAndActiveCoachWithUnreadCount() throws Exception {
        String student = bearer("t001");
        String coach = bearer("c001");

        mvc.perform(get("/api/chat/unread").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unread").value(0));
        mvc.perform(get("/api/chat/unread").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unread").value(0));

        mvc.perform(post("/api/chat/messages")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":\"T-001\",\"content\":\"今天训练有点吃力\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.studentId").value("T-001"))
                .andExpect(jsonPath("$.coachId").value("C-001"))
                .andExpect(jsonPath("$.senderId").value("T-001"));

        mvc.perform(get("/api/chat/unread").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unread").value(1));
        mvc.perform(get("/api/chat/unread").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unread").value(0));

        mvc.perform(post("/api/chat/messages")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":\"T-001\",\"content\":\"先降低重量，保持动作标准\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.senderId").value("C-001"));

        mvc.perform(get("/api/chat/messages").param("studentId", "T-001")
                        .header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.messages.length()").value(2))
                .andExpect(jsonPath("$.unreadCount").value(1));
    }

    @Test
    void privateChatRejectsAdminAndNonResponsibleCoach() throws Exception {
        String student = bearer("t001");
        String admin = bearer("a001");
        String otherCoach = bearer("c002");

        mvc.perform(post("/api/chat/messages")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":\"T-001\",\"content\":\"管理员越权\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/chat/messages").param("studentId", "T-001")
                        .header("Authorization", admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/chat/unread").header("Authorization", admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/chat/messages").param("studentId", "T-001")
                        .header("Authorization", otherCoach))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/chat/messages")
                        .header("Authorization", otherCoach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":\"T-001\",\"content\":\"非负责教练越权\"}"))
                .andExpect(status().isForbidden());
        // 学员不能冒充他人发送
        mvc.perform(post("/api/chat/messages")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":\"T-002\",\"content\":\"冒充\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void privateChatReadMarkersAreIdempotent() throws Exception {
        String student = bearer("t001");
        String coach = bearer("c001");

        mvc.perform(post("/api/chat/messages")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":\"T-001\",\"content\":\"问题一\"}"))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/chat/messages")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":\"T-001\",\"content\":\"问题二\"}"))
                .andExpect(status().isCreated());

        mvc.perform(post("/api/chat/read")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":\"T-001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.marked").value(2))
                .andExpect(jsonPath("$.unread").value(0));
        mvc.perform(post("/api/chat/read")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":\"T-001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.marked").value(0))
                .andExpect(jsonPath("$.unread").value(0));
        mvc.perform(get("/api/chat/unread").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unread").value(0));
    }
}
