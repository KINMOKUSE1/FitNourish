package com.fitnourish.invitation;

import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class InvitationTest extends ApiTestBase {

    @Autowired
    private InvitationRepository invitations;

    @Test
    @DisplayName("AC-INV-01 一次性邀请生成、token 接受、重复接受 409")
    void acInv01_createAcceptAndRepeatRejected() throws Exception {
        String coach = bearer("c002");
        String created = mvc.perform(post("/api/coach/invitations")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentUsername\":\"t001\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        String token = mapper.readTree(created).get("token").asText();
        String invitationId = mapper.readTree(created).get("id").asText();

        String accepted = mvc.perform(post("/api/invitations/accept")
                        .header("Authorization", bearer("t001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + token + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.coachId").value("C-002"))
                .andExpect(jsonPath("$.replacedRelationshipId").value("REL-001"))
                .andReturn().getResponse().getContentAsString();
        String relationshipId = mapper.readTree(accepted).get("relationshipId").asText();
        assertThat(relationshipId).isNotBlank();

        mvc.perform(post("/api/invitations/accept")
                        .header("Authorization", bearer("t001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + token + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVITATION_NOT_PENDING"));

        mvc.perform(get("/api/relationships/coach/me/students").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.students[0].id").value("T-001"))
                .andExpect(jsonPath("$.students[0].relationshipId").value(relationshipId));
        mvc.perform(get("/api/relationships/coach/me/students").header("Authorization", bearer("c001")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.students.length()").value(0));
        assertThat(invitations.findById(invitationId).orElseThrow().status).isEqualTo("ACCEPTED");
    }

    @Test
    @DisplayName("AC-INV-01 过期与撤销邀请不可接受")
    void acInv01_expiredAndRevoked() throws Exception {
        String coach = bearer("c002");
        String expired = mvc.perform(post("/api/coach/invitations")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentUsername\":\"t001\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        Invitation entity = invitations.findById(mapper.readTree(expired).get("id").asText()).orElseThrow();
        entity.expiresAt = LocalDateTime.now().minusHours(1);
        invitations.save(entity);
        mvc.perform(post("/api/invitations/accept")
                        .header("Authorization", bearer("t001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + mapper.readTree(expired).get("token").asText() + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVITATION_NOT_PENDING"));

        String revoked = mvc.perform(post("/api/coach/invitations")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentUsername\":\"t001\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String revokedId = mapper.readTree(revoked).get("id").asText();
        mvc.perform(post("/api/coach/invitations/" + revokedId + "/revoke").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REVOKED"));
        mvc.perform(post("/api/invitations/accept")
                        .header("Authorization", bearer("t001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + mapper.readTree(revoked).get("token").asText() + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVITATION_NOT_PENDING"));
    }

    @Test
    @DisplayName("AC-INV-02 方案A：旧教练只读历史，新教练只读全历史仅写新数据")
    void acInv02_coachChangeHistoryPermissions() throws Exception {
        String created = mvc.perform(post("/api/coach/invitations")
                        .header("Authorization", bearer("c002"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentUsername\":\"t001\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        mvc.perform(post("/api/invitations/accept")
                        .header("Authorization", bearer("t001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"" + mapper.readTree(created).get("token").asText() + "\"}"))
                .andExpect(status().isOk());

        String oldCoach = bearer("c001");
        mvc.perform(get("/api/profile/students/T-001").header("Authorization", oldCoach))
                .andExpect(status().isOk());
        mvc.perform(get("/api/coach/students/T-001/records").header("Authorization", oldCoach))
                .andExpect(status().isOk());
        mvc.perform(put("/api/profile/students/T-001")
                        .header("Authorization", oldCoach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"篡改\",\"experience\":\"初级\",\"sessionsPerWeek\":3,\"equipment\":\"哑铃\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", oldCoach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-12-01\",\"items\":[]}"))
                .andExpect(status().isForbidden());

        String newCoach = bearer("c002");
        mvc.perform(get("/api/profile/students/T-001").header("Authorization", newCoach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goal").value("增肌"));
        mvc.perform(get("/api/coach/students/T-001/plans").header("Authorization", newCoach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plans[0].id").exists());
        mvc.perform(put("/api/coach/plans/P-001")
                        .header("Authorization", newCoach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-12-01\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", newCoach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-12-01\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]}"))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/profile/students/T-001").header("Authorization", bearer("c002")))
                .andExpect(status().isOk());
        mvc.perform(post("/api/coach/invitations")
                        .header("Authorization", bearer("c001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentUsername\":\"t002\"}"))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/admin/relationships")
                        .header("Authorization", bearer("a001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"coachId\":\"C-001\",\"studentId\":\"T-002\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    @DisplayName("AC-INV-02 非负责教练 403，令牌/账号校验")
    void acInv02_validationAndUnrelatedCoach() throws Exception {
        mvc.perform(get("/api/profile/students/T-002").header("Authorization", bearer("c001")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/coach/invitations")
                        .header("Authorization", bearer("t001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentUsername\":\"t001\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/coach/invitations")
                        .header("Authorization", bearer("c002"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentUsername\":\"nobody\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/invitations/accept")
                        .header("Authorization", bearer("t001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"invalid-token\"}"))
                .andExpect(status().isNotFound());
    }
}
