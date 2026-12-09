package com.fitnourish.nutrition;

import com.fitnourish.profile.StudentProfile;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;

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

class NutritionTest extends ApiTestBase {

    @MockBean
    private AiNutritionGateway gateway;

    private AiNutritionGateway.NutritionDraft validDraft() {
        AiNutritionGateway.NutritionDraft draft = new AiNutritionGateway.NutritionDraft();
        draft.goal = "每日蛋白质充足";
        draft.body = "三餐规律，训练后补充蛋白质。";
        draft.mealExample = "鸡胸肉、米饭、青菜";
        return draft;
    }

    @Test
    @DisplayName("AC-05-01 人工编写并发布，学员可见且不调用 AI")
    void ac0501_manualPublish() throws Exception {
        String coach = bearer("c001");
        String created = mvc.perform(post("/api/coach/students/T-001/nutrition")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"每日蛋白质摄入充足\",\"body\":\"早餐补充蛋白质\",\"mealExample\":\"鸡胸肉、米饭\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("draft"))
                .andExpect(jsonPath("$.source").value("manual"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(created).get("id").asText();

        mvc.perform(post("/api/coach/nutrition/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("published"))
                .andExpect(jsonPath("$.confirmedBy").value("C-001"))
                .andExpect(jsonPath("$.confirmedAt").exists());

        String student = bearer("t001");
        mvc.perform(get("/api/student/nutrition/" + id).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goal").value("每日蛋白质摄入充足"))
                .andExpect(jsonPath("$.body").value("早餐补充蛋白质"))
                .andExpect(jsonPath("$.mealExample").value("鸡胸肉、米饭"));
        verify(gateway, never()).generate(any(), any());
    }

    @Test
    @DisplayName("AC-05-02 AI 生成饮食草稿，学员不可见且不发布")
    void ac0502_aiGenerateStubDraft() throws Exception {
        when(gateway.generate(any(StudentProfile.class), any())).thenReturn(validDraft());
        String coach = bearer("c001");
        String created = mvc.perform(post("/api/coach/students/T-001/nutrition/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("draft"))
                .andExpect(jsonPath("$.source").value("ai-stub"))
                .andExpect(jsonPath("$.realGeneration").value(false))
                .andExpect(jsonPath("$.goal").value("每日蛋白质充足"))
                .andExpect(jsonPath("$.body").isNotEmpty())
                .andExpect(jsonPath("$.mealExample").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(created).get("id").asText();

        String student = bearer("t001");
        String list = mvc.perform(get("/api/student/nutrition").header("Authorization", student))
                .andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain(id);
    }

    @Test
    @DisplayName("AC-05-03 学员不可见其他草稿")
    void ac0503_studentCannotSeeDraft() throws Exception {
        String student = bearer("t001");
        String list = mvc.perform(get("/api/student/nutrition").header("Authorization", student))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(list).contains("N-002").doesNotContain("N-001");

        String direct = mvc.perform(get("/api/student/nutrition/N-001").header("Authorization", student))
                .andExpect(status().isForbidden())
                .andReturn().getResponse().getContentAsString();
        assertThat(direct).doesNotContain("控制精制碳水").doesNotContain("三餐规律");
    }

    @Test
    @DisplayName("AC-05-04 AI 不可用不产生草稿")
    void ac0504_aiUnavailableNoDraft() throws Exception {
        when(gateway.generate(any(StudentProfile.class), any())).thenThrow(new RuntimeException("timeout"));
        String coach = bearer("c001");
        int before = mapper.readTree(mvc.perform(get("/api/coach/students/T-001/nutrition")
                        .header("Authorization", coach))
                .andReturn().getResponse().getContentAsString()).get("nutrition").size();

        mvc.perform(post("/api/coach/students/T-001/nutrition/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isGatewayTimeout())
                .andExpect(jsonPath("$.code").value("AI_UNAVAILABLE"))
                .andExpect(jsonPath("$.draftCreated").value(false))
                .andExpect(jsonPath("$.manualEntryAvailable").value(true));

        int after = mapper.readTree(mvc.perform(get("/api/coach/students/T-001/nutrition")
                        .header("Authorization", coach))
                .andReturn().getResponse().getContentAsString()).get("nutrition").size();
        assertThat(after).isEqualTo(before);
    }

    @Test
    @DisplayName("AC-05-05 修改草稿后转人工发布，学员看到修改版")
    void ac0505_editThenPublish() throws Exception {
        when(gateway.generate(any(StudentProfile.class), any())).thenReturn(validDraft());
        String coach = bearer("c001");
        String created = mvc.perform(post("/api/coach/students/T-001/nutrition/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(created).get("id").asText();

        mvc.perform(put("/api/coach/nutrition/" + id)
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mealExample\":\"修改后的餐食示例\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mealExample").value("修改后的餐食示例"));
        mvc.perform(post("/api/coach/nutrition/" + id + "/adopt-as-manual").header("Authorization", coach))
                .andExpect(status().isOk());
        mvc.perform(post("/api/coach/nutrition/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.confirmedBy").value("C-001"));

        String student = bearer("t001");
        mvc.perform(get("/api/student/nutrition/" + id).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mealExample").value("修改后的餐食示例"));
    }

    @Test
    @DisplayName("AC-05-06 新周期不覆盖旧饮食建议与餐食记录")
    void ac0506_newCycleKeepsHistory() throws Exception {
        String coach = bearer("c001");
        String created = mvc.perform(post("/api/coach/students/T-001/nutrition")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"新周期目标\",\"body\":\"新周期正文\",\"mealExample\":\"新周期餐食\"}"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(created).get("id").asText();
        mvc.perform(post("/api/coach/nutrition/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isOk());

        String student = bearer("t001");
        mvc.perform(get("/api/student/nutrition/N-002").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.goal").value("每日蛋白质摄入充足"))
                .andExpect(jsonPath("$.body").value("早餐补充蛋白质，训练后及时进食。"))
                .andExpect(jsonPath("$.mealExample").value("鸡胸肉、米饭、青菜"));
        mvc.perform(get("/api/records/M-001").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mealText").value("鸡胸肉、米饭、青菜"));
    }

    @Test
    @DisplayName("AC-05-07 目标/正文缺失不得发布")
    void ac0507_missingContentRejected() throws Exception {
        String coach = bearer("c001");
        String created = mvc.perform(post("/api/coach/students/T-001/nutrition")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"\",\"body\":\"\",\"mealExample\":\"\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(created).get("id").asText();

        mvc.perform(post("/api/coach/nutrition/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("饮食目标")));

        mvc.perform(put("/api/coach/nutrition/" + id)
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"有目标\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/coach/nutrition/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("建议正文")));

        String student = bearer("t001");
        String list = mvc.perform(get("/api/student/nutrition").header("Authorization", student))
                .andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain(id);
    }

    @Test
    @DisplayName("AC-05-08 非负责教练生成/发布被拒")
    void ac0508_unrelatedCoachCannotOperate() throws Exception {
        String other = bearer("c002");
        mvc.perform(post("/api/coach/students/T-001/nutrition/ai-draft")
                        .header("Authorization", other)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/coach/nutrition/N-001/publish").header("Authorization", other))
                .andExpect(status().isForbidden());
        verify(gateway, never()).generate(any(), any());
    }

    @Test
    @DisplayName("AC-05-09 放弃草稿不影响已发布建议")
    void ac0509_discardDraft() throws Exception {
        String coach = bearer("c001");
        String created = mvc.perform(post("/api/coach/students/T-001/nutrition")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goal\":\"待放弃\",\"body\":\"正文\",\"mealExample\":\"示例\"}"))
                .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(created).get("id").asText();

        mvc.perform(post("/api/coach/nutrition/" + id + "/discard").header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("discarded"));

        String student = bearer("t001");
        String list = mvc.perform(get("/api/student/nutrition").header("Authorization", student))
                .andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain(id).contains("N-002");
        mvc.perform(get("/api/student/nutrition/N-002").header("Authorization", student))
                .andExpect(status().isOk());
    }
}
