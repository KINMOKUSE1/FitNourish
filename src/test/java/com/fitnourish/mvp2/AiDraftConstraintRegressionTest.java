package com.fitnourish.mvp2;

import com.fitnourish.plan.AiTrainingGateway;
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
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** AC-AI-01 / AC-REG-01：两类 AI 模拟草稿约束与三角色权限回归门禁。 */
class AiDraftConstraintRegressionTest extends ApiTestBase {

    @MockBean
    private AiTrainingGateway gateway;

    private AiTrainingGateway.TrainingDraft validDraft() {
        AiTrainingGateway.TrainingItem item = new AiTrainingGateway.TrainingItem();
        item.exerciseId = "ACT-001";
        item.sets = 3;
        item.reps = 10;
        item.weightKg = 12;
        AiTrainingGateway.TrainingDraft draft = new AiTrainingGateway.TrainingDraft();
        draft.trainingDate = LocalDate.of(2026, 12, 30);
        draft.items = List.of(item);
        return draft;
    }

    @Test
    @DisplayName("AC-AI-01 训练 AI 模拟草稿不可直接发布，须 adopt-as-manual 且显式确认")
    void trainingAiStubRequiresAdoptAsManual() throws Exception {
        when(gateway.generate(any(StudentProfile.class), any())).thenReturn(validDraft());
        String coach = bearer("c001");

        String created = mvc.perform(post("/api/coach/students/T-001/plans/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("draft"))
                .andExpect(jsonPath("$.source").value("ai-stub"))
                .andExpect(jsonPath("$.realGeneration").value(false))
                .andReturn().getResponse().getContentAsString();
        assertThat(created).doesNotContain("真实生成成功");
        String id = mapper.readTree(created).get("id").asText();

        mvc.perform(post("/api/coach/plans/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
        mvc.perform(post("/api/coach/deliveries/" + id + "/adopt-as-manual")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"publish\":true}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFIRM_REQUIRED"));

        String published = mvc.perform(post("/api/coach/deliveries/" + id + "/adopt-as-manual")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"publish\":true,\"confirmed\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("published"))
                .andExpect(jsonPath("$.source").value("manual"))
                .andExpect(jsonPath("$.realGeneration").value(false))
                .andReturn().getResponse().getContentAsString();
        assertThat(published).doesNotContain("真实生成成功");
    }

    @Test
    @DisplayName("AC-AI-01 营养 AI 模拟草稿不可直接发布，须 adopt-as-manual 且显式确认")
    void nutritionAiStubRequiresAdoptAsManual() throws Exception {
        String coach = bearer("c001");
        String created = mvc.perform(post("/api/coach/students/T-001/nutrition/ai-draft")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("draft"))
                .andExpect(jsonPath("$.source").value("ai-stub"))
                .andExpect(jsonPath("$.realGeneration").value(false))
                .andReturn().getResponse().getContentAsString();
        assertThat(created).doesNotContain("真实生成成功");
        String id = mapper.readTree(created).get("id").asText();

        mvc.perform(post("/api/coach/nutrition/" + id + "/publish").header("Authorization", coach))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
        mvc.perform(post("/api/coach/deliveries/" + id + "/adopt-as-manual")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"publish\":true}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFIRM_REQUIRED"));

        String published = mvc.perform(post("/api/coach/deliveries/" + id + "/adopt-as-manual")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"publish\":true,\"confirmed\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("published"))
                .andExpect(jsonPath("$.source").value("manual"))
                .andExpect(jsonPath("$.realGeneration").value(false))
                .andReturn().getResponse().getContentAsString();
        assertThat(published).doesNotContain("真实生成成功");
    }

    @Test
    @DisplayName("AC-REG-01 三角色权限回归：管理员隐私隔离、非负责教练与跨学员拒绝")
    void threeRolePermissionRegression() throws Exception {
        String admin = bearer("a001");
        String activeCoach = bearer("c001");
        String otherCoach = bearer("c002");
        String student = bearer("t001");

        // 管理员保留演示建关系入口（BP-02 豁免），但不得访问私人交流、反馈与照片
        mvc.perform(get("/api/chat/unread").header("Authorization", admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/chat/messages").param("studentId", "T-001").header("Authorization", admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/records/R-001/feedback").header("Authorization", admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/compare").param("studentId", "T-001").header("Authorization", admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/accounts").header("Authorization", admin))
                .andExpect(status().isOk());

        // 非负责教练不得读档案、私聊或对比照片
        mvc.perform(get("/api/coach/students/T-001/onboarding").header("Authorization", otherCoach))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/chat/messages").param("studentId", "T-001").header("Authorization", otherCoach))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/compare").param("studentId", "T-001").header("Authorization", otherCoach))
                .andExpect(status().isForbidden());

        // 学员不得冒充他人读档案、私聊或对比照片
        mvc.perform(get("/api/coach/students/T-002/onboarding").header("Authorization", student))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/chat/messages").param("studentId", "T-002").header("Authorization", student))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/compare").param("studentId", "T-002").header("Authorization", student))
                .andExpect(status().isForbidden());

        // 负责教练不得调用学员端或管理员端专用接口
        mvc.perform(get("/api/student/plans").header("Authorization", activeCoach))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/accounts").header("Authorization", activeCoach))
                .andExpect(status().isForbidden());
    }
}
