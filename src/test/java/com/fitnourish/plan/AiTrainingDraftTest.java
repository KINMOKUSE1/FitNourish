package com.fitnourish.plan;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitnourish.profile.StudentProfile;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AiTrainingDraftTest extends ApiTestBase {

    @MockBean
    private AiTrainingGateway gateway;

    private AiTrainingGateway.TrainingDraft validDraft() {
        AiTrainingGateway.TrainingItem item = new AiTrainingGateway.TrainingItem();
        item.exerciseId = "ACT-001";
        item.sets = 3;
        item.reps = 10;
        item.weightKg = 12;
        AiTrainingGateway.TrainingDraft draft = new AiTrainingGateway.TrainingDraft();
        draft.trainingDate = LocalDate.of(2026, 11, 16);
        draft.items = List.of(item);
        return draft;
    }

    private int planCount(String coach) throws Exception {
        return mapper.readTree(mvc.perform(get("/api/coach/students/T-001/plans")
                        .header("Authorization", coach))
                .andReturn().getResponse().getContentAsString()).get("plans").size();
    }

    @Test
    @DisplayName("AC-04-01 生成训练计划草案但不发布")
    void ac0401_generateStubDraft() throws Exception {
        when(gateway.generate(any(), any())).thenReturn(validDraft());
        String coach = bearer("c001");
        String body = mvc.perform(post("/api/coach/students/T-001/plans/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"prompt\":\"一周训练\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("draft"))
                .andExpect(jsonPath("$.source").value("ai-stub"))
                .andExpect(jsonPath("$.realGeneration").value(false))
                .andExpect(jsonPath("$.draftCreated").value(true))
                .andExpect(jsonPath("$.trainingDate").value("2026-11-16"))
                .andExpect(jsonPath("$.items[0].exerciseId").value("ACT-001"))
                .andExpect(jsonPath("$.items[0].sets").value(3))
                .andExpect(jsonPath("$.items[0].reps").value(10))
                .andExpect(jsonPath("$.items[0].weightKg").value(12))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(body).get("id").asText();

        String student = bearer("t001");
        String list = mvc.perform(get("/api/student/plans").header("Authorization", student))
                .andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain(id);
    }

    @Test
    @DisplayName("AC-04-02 学员不可触发 AI 生成")
    void ac0402_studentCannotGenerate() throws Exception {
        String coach = bearer("c001");
        int before = planCount(coach);
        String student = bearer("t001");
        mvc.perform(post("/api/coach/students/T-001/plans/ai-draft")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
        verify(gateway, never()).generate(any(), any());
        assertThat(planCount(coach)).isEqualTo(before);
    }

    @Test
    @DisplayName("AC-04-03 输出缺日期不保存并给人工入口")
    void ac0403_invalidOutputRejected() throws Exception {
        AiTrainingGateway.TrainingDraft invalid = validDraft();
        invalid.trainingDate = null;
        when(gateway.generate(any(), any())).thenReturn(invalid);
        String coach = bearer("c001");
        int before = planCount(coach);

        String body = mvc.perform(post("/api/coach/students/T-001/plans/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("AI_OUTPUT_INVALID"))
                .andExpect(jsonPath("$.draftCreated").value(false))
                .andExpect(jsonPath("$.manualEntryAvailable").value(true))
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("训练日期")))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("哑铃卧推");
        assertThat(planCount(coach)).isEqualTo(before);
    }

    @Test
    @DisplayName("AC-04-04 AI 不可用不产生草稿，人工路径可用")
    void ac0404_aiUnavailableNoDraft() throws Exception {
        when(gateway.generate(any(), any())).thenThrow(new AiUnavailableException("timeout"));
        String coach = bearer("c001");
        int before = planCount(coach);

        mvc.perform(post("/api/coach/students/T-001/plans/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isGatewayTimeout())
                .andExpect(jsonPath("$.code").value("AI_UNAVAILABLE"))
                .andExpect(jsonPath("$.draftCreated").value(false))
                .andExpect(jsonPath("$.manualEntryAvailable").value(true));
        assertThat(planCount(coach)).isEqualTo(before);
    }

    @Test
    @DisplayName("AC-04-05 修改 AI 草稿组数并转人工后发布")
    void ac0405_editThenPublish() throws Exception {
        when(gateway.generate(any(), any())).thenReturn(validDraft());
        String coach = bearer("c001");
        String draft = mvc.perform(post("/api/coach/students/T-001/plans/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(draft).get("id").asText();

        mvc.perform(put("/api/coach/plans/" + id)
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":5,\"reps\":8,\"weightKg\":8}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].sets").value(5));
        mvc.perform(post("/api/coach/plans/" + id + "/adopt-as-manual").header("Authorization", coach))
                .andExpect(status().isOk());
        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.confirmedBy").value("C-001"))
                .andExpect(jsonPath("$.confirmedAt").exists());

        String student = bearer("t001");
        mvc.perform(get("/api/student/plans/" + id).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].sets").value(5));
    }

    @Test
    @DisplayName("AC-04-06 放弃草稿不影响已发布计划")
    void ac0406_discardDraft() throws Exception {
        when(gateway.generate(any(), any())).thenReturn(validDraft());
        String coach = bearer("c001");
        String draft = mvc.perform(post("/api/coach/students/T-001/plans/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(draft).get("id").asText();

        mvc.perform(post("/api/coach/plans/" + id + "/discard").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("discarded"));
        String student = bearer("t001");
        String list = mvc.perform(get("/api/student/plans").header("Authorization", student))
                .andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain(id).contains("P-001");
    }

    @Test
    @DisplayName("AC-04-07 非负责教练不能生成")
    void ac0407_unrelatedCoachCannotGenerate() throws Exception {
        String other = bearer("c002");
        mvc.perform(post("/api/coach/students/T-001/plans/ai-draft")
                        .header("Authorization", other)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
        verify(gateway, never()).generate(any(), any());
    }

    @Test
    @DisplayName("AC-04-08 人工路径不触发 AI 且可发布")
    void ac0408_manualPathWithoutAi() throws Exception {
        String coach = bearer("c001");
        String draft = mvc.perform(post("/api/coach/students/T-001/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-11-24\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.source").value("manual"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(draft).get("id").asText();
        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isOk());
        verify(gateway, never()).generate(any(), any());
    }

    @Test
    @DisplayName("AC-04-09 模拟 AI 草稿不可直接发布，转人工后可发布")
    void ac0409_stubNotPublishableAsAi() throws Exception {
        when(gateway.generate(any(), any())).thenReturn(validDraft());
        String coach = bearer("c001");
        String draft = mvc.perform(post("/api/coach/students/T-001/plans/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(draft).get("id").asText();

        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("模拟 AI")))
                .andExpect(jsonPath("$.confirmedAt").doesNotExist());

        mvc.perform(post("/api/coach/plans/" + id + "/adopt-as-manual").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("manual"))
                .andExpect(jsonPath("$.realGeneration").value(false));
        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("published"));
    }
}
