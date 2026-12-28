package com.fitnourish.library;

import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class LibraryTest extends ApiTestBase {

    @Test
    @DisplayName("AC-LIB-01 管理员维护动作库/食物库与启停，重复编码 409")
    void acLib01_adminMaintainsLibraries() throws Exception {
        String admin = bearer("a001");
        mvc.perform(post("/api/admin/exercise-library")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"壶铃深蹲\",\"category\":\"下肢\",\"defaultSets\":3,\"defaultReps\":12}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.enabled").value(true));
        mvc.perform(post("/api/admin/exercise-library")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"壶铃深蹲\",\"category\":\"下肢\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_CODE"));

        String created = mvc.perform(post("/api/admin/food-library")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"鸡胸肉\",\"category\":\"蛋白\",\"kcalPer100g\":165}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("鸡胸肉"))
                .andReturn().getResponse().getContentAsString();
        String foodId = mapper.readTree(created).get("id").asText();
        mvc.perform(put("/api/admin/food-library/" + foodId + "/enabled")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false));

        mvc.perform(get("/api/public/food-library").header("Authorization", bearer("c001")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));
        mvc.perform(post("/api/admin/food-library")
                        .header("Authorization", bearer("c001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"牛肉\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("AC-LIB-02 教练仅能引用启用项编排模板，停用项拒绝")
    void acLib02_templateOnlyReferencesEnabledItems() throws Exception {
        String admin = bearer("a001");
        String created = mvc.perform(post("/api/admin/food-library")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"停用食材\",\"category\":\"其他\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String disabledFoodId = mapper.readTree(created).get("id").asText();
        mvc.perform(put("/api/admin/food-library/" + disabledFoodId + "/enabled")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":false}"))
                .andExpect(status().isOk());

        String enabledExercise = mvc.perform(post("/api/admin/exercise-library")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"哑铃卧推\",\"category\":\"上肢\",\"defaultSets\":3,\"defaultReps\":10}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String exerciseId = mapper.readTree(enabledExercise).get("id").asText();

        String coach = bearer("c001");
        mvc.perform(post("/api/coach/templates")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"TRAINING\",\"title\":\"上肢基础\",\"exerciseIds\":[\"" + exerciseId + "\"]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        mvc.perform(post("/api/coach/templates")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"NUTRITION\",\"title\":\"增肌餐\",\"foodIds\":[\"" + disabledFoodId + "\"]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DISABLED_ITEM"));

        mvc.perform(post("/api/coach/templates")
                        .header("Authorization", bearer("t001"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"TRAINING\",\"title\":\"非法\",\"exerciseIds\":[\"ACT-001\"]}"))
                .andExpect(status().isForbidden());
    }
}
