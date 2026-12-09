package com.fitnourish.plan;

import com.fitnourish.admin.Exercise;
import com.fitnourish.admin.ExerciseRepository;
import com.fitnourish.auth.Account;
import com.fitnourish.common.ApiException;
import com.fitnourish.profile.StudentProfile;
import com.fitnourish.profile.StudentProfileRepository;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class AiTrainingService {
    private final AiTrainingGateway gateway;
    private final StudentProfileRepository profiles;
    private final ExerciseRepository exercises;
    private final RelationshipService relationships;
    private final PlanService plans;

    public AiTrainingService(AiTrainingGateway gateway, StudentProfileRepository profiles,
                             ExerciseRepository exercises, RelationshipService relationships, PlanService plans) {
        this.gateway = gateway;
        this.profiles = profiles;
        this.exercises = exercises;
        this.relationships = relationships;
        this.plans = plans;
    }

    public Map<String, Object> generate(Account coach, String studentId, String prompt) {
        relationships.requireActiveCoach(coach, studentId);
        StudentProfile profile = profiles.findByStudentId(studentId)
                .orElseThrow(() -> new ApiException(422, "VALIDATION", "学员档案未完善，无法生成训练计划"));

        AiTrainingGateway.TrainingDraft draft;
        try {
            draft = gateway.generate(profile, prompt);
        } catch (AiUnavailableException ex) {
            Map<String, Object> details = new LinkedHashMap<>();
            details.put("draftCreated", false);
            details.put("manualEntryAvailable", true);
            throw new ApiException(504, "AI_UNAVAILABLE", "AI 服务不可用，请改用手工编写", details);
        }

        String reason = validate(profile, draft);
        if (reason != null) {
            Map<String, Object> details = new LinkedHashMap<>();
            details.put("draftCreated", false);
            details.put("manualEntryAvailable", true);
            throw new ApiException(422, "AI_OUTPUT_INVALID", reason, details);
        }

        List<PlanService.ItemSpec> specs = new ArrayList<>();
        for (AiTrainingGateway.TrainingItem item : draft.items) {
            Exercise exercise = exercises.findById(item.exerciseId).get();
            specs.add(new PlanService.ItemSpec(exercise, item.sets, item.reps, item.weightKg));
        }
        Map<String, Object> view = plans.createAiDraft(coach.id, studentId, specs, draft.trainingDate);
        view.put("draftCreated", true);
        view.put("manualEntryAvailable", true);
        return view;
    }

    private String validate(StudentProfile profile, AiTrainingGateway.TrainingDraft draft) {
        if (draft == null || draft.trainingDate == null) {
            return "生成结果缺少训练日期";
        }
        if (draft.items == null || draft.items.isEmpty()) {
            return "生成结果没有动作条目";
        }
        String equipment = profile.equipment == null ? "" : profile.equipment;
        for (AiTrainingGateway.TrainingItem item : draft.items) {
            Exercise exercise = exercises.findById(item.exerciseId).orElse(null);
            if (exercise == null) {
                return "生成结果引用了不存在的动作";
            }
            if (!exercise.enabled) {
                return "生成结果引用了已停用的动作";
            }
            if (exercise.name.contains("哑铃") && !equipment.contains("哑铃")) {
                return "动作超出学员可用器械范围";
            }
            if (item.sets <= 0 || item.reps <= 0 || item.weightKg < 0) {
                return "生成结果的组数、次数或重量不合法";
            }
        }
        return null;
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
}
