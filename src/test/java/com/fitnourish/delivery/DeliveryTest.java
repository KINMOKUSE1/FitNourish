package com.fitnourish.delivery;

import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DeliveryTest extends ApiTestBase {

    @Test
    @DisplayName("AC-PLAN-01 模板交付训练/营养两类计划，未确认直接发布 409")
    void acPlan01_deliverFromTemplateWithConfirmation() throws Exception {
        String admin = bearer("a001");
        String exercise = mvc.perform(post("/api/admin/exercise-library")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"哑铃卧推\",\"category\":\"上肢\",\"defaultSets\":3,\"defaultReps\":10}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String exerciseId = mapper.readTree(exercise).get("id").asText();
        String food = mvc.perform(post("/api/admin/food-library")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"鸡胸肉\",\"category\":\"蛋白\",\"kcalPer100g\":165}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String foodId = mapper.readTree(food).get("id").asText();

        String coach = bearer("c001");
        String trainingTemplate = mvc.perform(post("/api/coach/templates")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"TRAINING\",\"title\":\"力量基础\",\"exerciseIds\":[\"" + exerciseId + "\"],\"sets\":3,\"reps\":10,\"weightKg\":12}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String trainingTemplateId = mapper.readTree(trainingTemplate).get("id").asText();
        String nutritionTemplate = mvc.perform(post("/api/coach/templates")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"NUTRITION\",\"title\":\"增肌餐\",\"foodIds\":[\"" + foodId + "\"],\"mealExample\":\"鸡胸肉、米饭\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String nutritionTemplateId = mapper.readTree(nutritionTemplate).get("id").asText();

        mvc.perform(post("/api/coach/students/T-001/deliveries")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"templateId\":\"" + trainingTemplateId + "\",\"confirmed\":false}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFIRM_REQUIRED"));

        mvc.perform(post("/api/coach/students/T-001/deliveries")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"templateId\":\"" + trainingTemplateId + "\",\"confirmed\":true,\"trainingDate\":\"2026-12-20\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("TRAINING"))
                .andExpect(jsonPath("$.status").value("published"))
                .andExpect(jsonPath("$.supersededPreviousId").value("P-001"));

        mvc.perform(post("/api/coach/students/T-001/deliveries")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"templateId\":\"" + nutritionTemplateId + "\",\"confirmed\":true}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("NUTRITION"))
                .andExpect(jsonPath("$.status").value("published"));
    }

    @Test
    @DisplayName("AC-PLAN-02 AI 模拟草稿显式标识，须 adopt-as-manual 才可发布")
    void acPlan02_aiStubRequiresAdoptAsManual() throws Exception {
        String coach = bearer("c001");
        mvc.perform(post("/api/coach/plans/D-001/publish").header("Authorization", coach))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/coach/nutrition/N-001/publish").header("Authorization", coach))
                .andExpect(status().isConflict());

        mvc.perform(post("/api/coach/deliveries/D-001/adopt-as-manual")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"publish\":true,\"confirmed\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("published"))
                .andExpect(jsonPath("$.source").value("manual"))
                .andExpect(jsonPath("$.realGeneration").value(false));

        mvc.perform(post("/api/coach/deliveries/N-001/adopt-as-manual")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"publish\":true,\"confirmed\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("published"))
                .andExpect(jsonPath("$.source").value("manual"))
                .andExpect(jsonPath("$.realGeneration").value(false));
    }
}
