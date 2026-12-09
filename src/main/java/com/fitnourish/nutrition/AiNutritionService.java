package com.fitnourish.nutrition;

import com.fitnourish.auth.Account;
import com.fitnourish.common.ApiException;
import com.fitnourish.profile.StudentProfile;
import com.fitnourish.profile.StudentProfileRepository;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class AiNutritionService {
    private final AiNutritionGateway gateway;
    private final StudentProfileRepository profiles;
    private final RelationshipService relationships;
    private final NutritionService nutrition;

    public AiNutritionService(AiNutritionGateway gateway, StudentProfileRepository profiles,
                              RelationshipService relationships, NutritionService nutrition) {
        this.gateway = gateway;
        this.profiles = profiles;
        this.relationships = relationships;
        this.nutrition = nutrition;
    }

    public Map<String, Object> generate(Account coach, String studentId, String prompt) {
        relationships.requireActiveCoach(coach, studentId);
        StudentProfile profile = profiles.findByStudentId(studentId)
                .orElseThrow(() -> new ApiException(422, "VALIDATION", "学员档案未完善，无法生成饮食建议"));
        AiNutritionGateway.NutritionDraft draft;
        try {
            draft = gateway.generate(profile, prompt);
        } catch (RuntimeException ex) {
            if (ex instanceof ApiException api) {
                throw api;
            }
            Map<String, Object> details = new LinkedHashMap<>();
            details.put("draftCreated", false);
            details.put("manualEntryAvailable", true);
            throw new ApiException(504, "AI_UNAVAILABLE", "AI 服务不可用，请改用手工填写", details);
        }
        if (draft == null || draft.goal == null || draft.goal.isBlank()
                || draft.body == null || draft.body.isBlank()
                || draft.mealExample == null || draft.mealExample.isBlank()) {
            Map<String, Object> details = new LinkedHashMap<>();
            details.put("draftCreated", false);
            details.put("manualEntryAvailable", true);
            throw new ApiException(422, "AI_OUTPUT_INVALID", "生成结果缺少饮食目标、建议正文或餐食示例", details);
        }
        NutritionAdvice item = nutrition.createInternal(coach.id, studentId, draft.goal,
                draft.body, draft.mealExample, NutritionService.AI_STUB);
        Map<String, Object> view = NutritionService.view(item);
        view.put("draftCreated", true);
        view.put("manualEntryAvailable", true);
        return view;
    }
}
