package com.fitnourish.delivery;

import com.fitnourish.admin.Exercise;
import com.fitnourish.admin.ExerciseRepository;
import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Roles;
import com.fitnourish.library.ExerciseLibraryItem;
import com.fitnourish.library.ExerciseLibraryRepository;
import com.fitnourish.library.FoodLibraryItem;
import com.fitnourish.library.FoodLibraryRepository;
import com.fitnourish.library.LibraryService;
import com.fitnourish.library.PlanTemplate;
import com.fitnourish.library.PlanTemplateRepository;
import com.fitnourish.nutrition.NutritionAdvice;
import com.fitnourish.nutrition.NutritionRepository;
import com.fitnourish.nutrition.NutritionService;
import com.fitnourish.plan.PlanRepository;
import com.fitnourish.plan.PlanService;
import com.fitnourish.plan.TrainingPlan;
import com.fitnourish.relationship.RelationshipService;
import com.fitnourish.versioning.PlanVersionService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 模板交付训练/营养两类计划与 AI 模拟草稿转人工（AC-PLAN-01 / AC-PLAN-02）。 */
@Service
public class DeliveryService {
    private final PlanTemplateRepository templates;
    private final ExerciseLibraryRepository exerciseLibrary;
    private final FoodLibraryRepository foodLibrary;
    private final ExerciseRepository exercises;
    private final LibraryService library;
    private final PlanRepository plans;
    private final PlanService planService;
    private final NutritionRepository nutrition;
    private final NutritionService nutritionService;
    private final RelationshipService relationships;
    private final PlanVersionService versions;

    public DeliveryService(PlanTemplateRepository templates, ExerciseLibraryRepository exerciseLibrary,
                           FoodLibraryRepository foodLibrary, ExerciseRepository exercises,
                           LibraryService library, PlanRepository plans, PlanService planService,
                           NutritionRepository nutrition, NutritionService nutritionService,
                           RelationshipService relationships, PlanVersionService versions) {
        this.templates = templates;
        this.exerciseLibrary = exerciseLibrary;
        this.foodLibrary = foodLibrary;
        this.exercises = exercises;
        this.library = library;
        this.plans = plans;
        this.planService = planService;
        this.nutrition = nutrition;
        this.nutritionService = nutritionService;
        this.relationships = relationships;
        this.versions = versions;
    }

    @Transactional
    public Map<String, Object> deliver(Account coach, String studentId, Map<String, Object> body) {
        relationships.requireActiveCoach(coach, studentId);
        String templateId = str(body.get("templateId"));
        if (templateId == null || templateId.isBlank()) {
            throw new ApiException(400, "VALIDATION", "模板编号不能为空");
        }
        if (!Boolean.TRUE.equals(body.get("confirmed"))) {
            throw new ApiException(409, "CONFIRM_REQUIRED", "计划交付须由教练显式确认后发布");
        }
        PlanTemplate template = templates.findById(templateId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "模板不存在"));
        if (!template.coachId.equals(coach.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        library.assertTemplateUsable(template);
        Map<String, Object> payload = library.parseBody(template.bodyJson);
        return LibraryService.TRAINING.equals(template.type)
                ? deliverTraining(coach, studentId, payload, body)
                : deliverNutrition(coach, studentId, payload);
    }

    @Transactional
    public Map<String, Object> adoptAsManual(Account coach, String id, Map<String, Object> body) {
        boolean publish = Boolean.TRUE.equals(body.get("publish"));
        if (publish && !Boolean.TRUE.equals(body.get("confirmed"))) {
            throw new ApiException(409, "CONFIRM_REQUIRED", "发布须由教练显式确认");
        }
        TrainingPlan training = plans.findById(id).orElse(null);
        if (training != null) {
            Map<String, Object> view = planService.adoptAsManual(coach, id);
            if (publish) view = planService.publish(coach, id);
            return view;
        }
        NutritionAdvice advice = nutrition.findById(id).orElse(null);
        if (advice != null) {
            Map<String, Object> view = nutritionService.adoptAsManual(coach, id);
            if (publish) view = nutritionService.publish(coach, id);
            return view;
        }
        throw new ApiException(404, "NOT_FOUND", "草稿不存在");
    }

    private Map<String, Object> deliverTraining(Account coach, String studentId,
                                                Map<String, Object> payload, Map<String, Object> body) {
        List<String> exerciseIds = strings(payload.get("exerciseIds"));
        if (exerciseIds.isEmpty()) {
            throw new ApiException(400, "DISABLED_ITEM", "模板未包含可用动作");
        }
        int sets = integer(payload.get("sets")) == null ? 3 : integer(payload.get("sets"));
        int reps = integer(payload.get("reps")) == null ? 10 : integer(payload.get("reps"));
        double weight = number(payload.get("weightKg")) == null ? 12 : number(payload.get("weightKg"));
        List<Exercise> enabled = exercises.findAllByOrderByCreatedAtAsc().stream()
                .filter(e -> e.enabled).toList();
        List<PlanService.ItemSpec> specs = new ArrayList<>();
        for (String libraryId : exerciseIds) {
            ExerciseLibraryItem item = exerciseLibrary.findById(libraryId)
                    .orElseThrow(() -> new ApiException(400, "DISABLED_ITEM", "动作库条目不存在"));
            Exercise matched = enabled.stream()
                    .filter(e -> e.name.equals(item.name)).findFirst()
                    .orElseThrow(() -> new ApiException(400, "DISABLED_ITEM", "动作库条目未关联可用动作: " + item.name));
            specs.add(new PlanService.ItemSpec(matched, sets, reps, weight));
        }
        LocalDate date = body.get("trainingDate") == null ? LocalDate.now() : PlanService.parseDate(body.get("trainingDate"));
        TrainingPlan created = planService.createInternal(coach.id, studentId, date, specs, PlanService.MANUAL);
        String newId = created.id;
        Map<String, Object> published = planService.publish(coach, newId);

        String supersededPreviousId = null;
        for (TrainingPlan old : plans.findByStudentIdAndStatusOrderByTrainingDateDescCreatedAtDesc(
                studentId, PlanService.PUBLISHED)) {
            if (old.id.equals(newId)) continue;
            old.status = PlanVersionService.SUPERSEDED;
            old.supersededBy = newId;
            plans.save(old);
            if (supersededPreviousId == null) supersededPreviousId = old.id;
        }
        Map<String, Object> result = new LinkedHashMap<>(published);
        result.put("type", LibraryService.TRAINING);
        result.put("supersededPreviousId", supersededPreviousId);
        return result;
    }

    private Map<String, Object> deliverNutrition(Account coach, String studentId, Map<String, Object> payload) {
        List<String> foodIds = strings(payload.get("foodIds"));
        List<String> names = new ArrayList<>();
        for (String id : foodIds) {
            FoodLibraryItem item = foodLibrary.findById(id)
                    .orElseThrow(() -> new ApiException(400, "DISABLED_ITEM", "食物库条目不存在"));
            names.add(item.name);
        }
        String mealExample = str(payload.get("mealExample"));
        if (mealExample == null || mealExample.isBlank()) mealExample = String.join("、", names);
        String goal = "按模板执行营养计划";
        String text = "依据启用食物库编排：" + String.join("、", names);
        NutritionAdvice draft = nutritionService.createInternal(
                coach.id, studentId, goal, text, mealExample, NutritionService.MANUAL);
        Map<String, Object> published = nutritionService.publish(coach, draft.id);

        String supersededPreviousId = null;
        for (NutritionAdvice old : nutrition.findByStudentIdAndStatusOrderByCreatedAtDesc(
                studentId, NutritionService.PUBLISHED)) {
            if (old.id.equals(draft.id)) continue;
            old.status = PlanVersionService.SUPERSEDED;
            old.supersededBy = draft.id;
            nutrition.save(old);
            if (supersededPreviousId == null) supersededPreviousId = old.id;
        }
        Map<String, Object> result = new LinkedHashMap<>(published);
        result.put("type", LibraryService.NUTRITION);
        result.put("supersededPreviousId", supersededPreviousId);
        return result;
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
    private static Integer integer(Object value) {
        if (value instanceof Number n) return n.intValue();
        if (value instanceof String s) {
            try { return Integer.parseInt(s.trim()); } catch (NumberFormatException ignored) { return null; }
        }
        return null;
    }
    private static Double number(Object value) {
        if (value instanceof Number n) return n.doubleValue();
        if (value instanceof String s) {
            try { return Double.parseDouble(s.trim()); } catch (NumberFormatException ignored) { return null; }
        }
        return null;
    }
    private static List<String> strings(Object raw) {
        List<String> list = new ArrayList<>();
        if (raw instanceof List<?> items) {
            for (Object o : items) if (o != null) list.add(String.valueOf(o));
        }
        return list;
    }
}
