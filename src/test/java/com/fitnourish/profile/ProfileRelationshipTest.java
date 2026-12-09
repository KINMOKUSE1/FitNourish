package com.fitnourish.profile;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ProfileRelationshipTest extends ApiTestBase {

    @Test
    @DisplayName("AC-02-01 学员保存四字段，负责教练可读")
    void ac0201_saveAndReadFourFields() throws Exception {
        String student = bearer("t001");
        mvc.perform(put("/api/profile/me")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"增肌\",\"experience\":\"初级\",\"sessionsPerWeek\":3,\"equipment\":\"哑铃\"}"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/profile/me").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goal").value("增肌"))
                .andExpect(jsonPath("$.sessionsPerWeek").value(3));

        String coach = bearer("c001");
        mvc.perform(get("/api/profile/students/T-001").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goal").value("增肌"))
                .andExpect(jsonPath("$.experience").value("初级"))
                .andExpect(jsonPath("$.sessionsPerWeek").value(3))
                .andExpect(jsonPath("$.equipment").value("哑铃"));
    }

    @Test
    @DisplayName("AC-02-02 必填缺失拒绝且不产生半成品")
    void ac0202_missingRequiredFieldRejected() throws Exception {
        String student = bearer("t001");
        String error = mvc.perform(put("/api/profile/me")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"增肌\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andReturn().getResponse().getContentAsString();
        assertThat(error).contains("训练经验").contains("每周可训练次数").contains("可用器械");

        mvc.perform(get("/api/profile/me").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goal").value("增肌"))
                .andExpect(jsonPath("$.experience").value("初级"));
    }

    @Test
    @DisplayName("AC-02-03 学员不能修改他人档案")
    void ac0203_studentCannotEditOtherProfile() throws Exception {
        String student = bearer("t001");
        mvc.perform(put("/api/profile/students/T-002")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"被篡改\",\"experience\":\"高级\",\"sessionsPerWeek\":9,\"equipment\":\"杠铃\"}"))
                .andExpect(status().isForbidden());

        String other = bearer("t002");
        mvc.perform(get("/api/profile/me").header("Authorization", other))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goal").value("减脂"))
                .andExpect(jsonPath("$.sessionsPerWeek").value(2));
    }

    @Test
    @DisplayName("AC-02-04 无关系教练不能读取档案")
    void ac0204_unrelatedCoachCannotReadProfile() throws Exception {
        String coach = bearer("c002");
        String body = mvc.perform(get("/api/profile/students/T-001").header("Authorization", coach))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("增肌").doesNotContain("初级")
                .doesNotContain("哑铃").doesNotContain("sessionsPerWeek");
    }

    @Test
    @DisplayName("AC-02-05 建立指导关系后负责教练可访问")
    void ac0205_establishRelationship() throws Exception {
        String coach = bearer("c001");
        mvc.perform(post("/api/relationships/REL-001/end").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ENDED"));

        String admin = bearer("a001");
        mvc.perform(post("/api/admin/relationships")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"coachId\":\"C-001\",\"studentId\":\"T-001\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        mvc.perform(get("/api/relationships/coach/me/students").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.students[0].id").value("T-001"));
        String student = bearer("t001");
        mvc.perform(get("/api/relationships/student/me/coach").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coach.id").value("C-001"));

        String unrelated = bearer("c002");
        mvc.perform(get("/api/profile/students/T-001").header("Authorization", unrelated))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("AC-02-06 结束关系保留历史，但不能再建计划")
    void ac0206_endRelationshipPreservesHistory() throws Exception {
        String coach = bearer("c001");
        mvc.perform(post("/api/relationships/REL-001/end").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ENDED"))
                .andExpect(jsonPath("$.endedAt").exists());

        String students = mvc.perform(get("/api/relationships/coach/me/students").header("Authorization", coach))
                .andReturn().getResponse().getContentAsString();
        assertThat(students).doesNotContain("T-001");

        mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-11-20\",\"items\":[]}"))
                .andExpect(status().isForbidden());

        mvc.perform(get("/api/records/R-001").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.feeling").value("偏累"))
                .andExpect(jsonPath("$.planSnapshot").value("哑铃卧推 3组×10次 12kg"));
        mvc.perform(get("/api/records/R-001/feedback").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questions[0].content").value("第三组没完成，需要补练吗？"));
    }

    @Test
    @DisplayName("AC-02-07 关系结束后提交新记录被拒且无新记录")
    void ac0207_submitAfterEndRejected() throws Exception {
        String student = bearer("t001");
        int before = mapper.readTree(mvc.perform(get("/api/student/records").header("Authorization", student))
                .andReturn().getResponse().getContentAsString()).get("records").size();

        String coach = bearer("c001");
        mvc.perform(post("/api/relationships/REL-001/end").header("Authorization", coach))
                .andExpect(status().isOk());

        mvc.perform(post("/api/student/records/training")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"planId\":\"P-001\",\"completedSets\":3,\"feeling\":\"正常\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RELATION_ENDED"));

        int after = mapper.readTree(mvc.perform(get("/api/student/records").header("Authorization", student))
                .andReturn().getResponse().getContentAsString()).get("records").size();
        assertThat(after).isEqualTo(before);
    }

    @Test
    @DisplayName("AC-02-08 重复建立 ACTIVE 关系被拒")
    void ac0208_duplicateActiveRelationshipRejected() throws Exception {
        String admin = bearer("a001");
        mvc.perform(post("/api/admin/relationships")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"coachId\":\"C-001\",\"studentId\":\"T-001\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("关系已存在")));

        String coach = bearer("c001");
        JsonNode students = mapper.readTree(mvc.perform(get("/api/relationships/coach/me/students")
                        .header("Authorization", coach))
                .andReturn().getResponse().getContentAsString()).get("students");
        long activeT001 = 0;
        for (JsonNode s : students) if ("T-001".equals(s.get("id").asText())) activeT001++;
        assertThat(activeT001).isEqualTo(1);
    }
}
