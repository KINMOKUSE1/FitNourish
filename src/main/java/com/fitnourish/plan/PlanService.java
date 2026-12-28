package com.fitnourish.plan;

import com.fitnourish.admin.Exercise;
import com.fitnourish.admin.ExerciseRepository;
import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import com.fitnourish.record.RecordRepository;
import com.fitnourish.record.RecordService;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class PlanService {
    public static final String DRAFT = "draft";
    public static final String PUBLISHED = "published";
    public static final String DISCARDED = "discarded";
    public static final String MANUAL = "manual";
    public static final String AI_STUB = "ai-stub";
    public static final String AI_REAL = "ai-real";

    private final PlanRepository plans;
    private final PlanItemRepository items;
    private final ExerciseRepository exercises;
    private final RelationshipService relationships;
    private final RecordRepository records;

    public PlanService(PlanRepository plans, PlanItemRepository items,
                       ExerciseRepository exercises, RelationshipService relationships,
                       RecordRepository records) {
        this.plans = plans;
        this.items = items;
        this.exercises = exercises;
        this.relationships = relationships;
        this.records = records;
    }

    @Transactional
    public Map<String, Object> create(Account coach, String studentId, Map<String, Object> body) {
        relationships.requireActiveCoach(coach, studentId);
        List<ItemSpec> specs = parseItems(body.get("items"));
        TrainingPlan plan = createInternal(coach.id, studentId, parseDate(body.get("trainingDate")), specs, MANUAL);
        return view(plan);
    }

    @Transactional
    public Map<String, Object> createAiDraft(String coachId, String studentId, List<ItemSpec> specs,
                                             LocalDate trainingDate) {
        TrainingPlan plan = createInternal(coachId, studentId, trainingDate, specs, AI_STUB);
        return view(plan);
    }

    @Transactional
    public Map<String, Object> update(Account coach, String id, Map<String, Object> body) {
        TrainingPlan plan = requireDraftForCoach(coach, id);
        if (body.containsKey("trainingDate")) {
            plan.trainingDate = parseDate(body.get("trainingDate"));
        }
        if (body.containsKey("items")) {
            List<ItemSpec> specs = parseItems(body.get("items"));
            items.deleteByPlanId(plan.id);
            saveItems(plan.id, specs);
        }
        plans.save(plan);
        return view(plan);
    }

    @Transactional
    public Map<String, Object> publish(Account coach, String id) {
        TrainingPlan plan = plans.findForUpdate(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "计划不存在"));
        if (!plan.coachId.equals(coach.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        relationships.requireActiveCoach(coach, plan.studentId);
        if (!DRAFT.equals(plan.status)) {
            throw new ApiException(409, "CONFLICT", "计划不是草稿或已发布");
        }
        if (AI_STUB.equals(plan.source)) {
            throw new ApiException(409, "CONFLICT", "模拟 AI 草稿不可直接发布，请先转为人工内容");
        }
        if (plan.trainingDate == null) {
            throw new ApiException(422, "VALIDATION", "训练日期不能为空");
        }
        List<TrainingPlanItem> planItems = items.findByPlanIdOrderBySortOrderAsc(plan.id);
        if (planItems.isEmpty()) {
            throw new ApiException(422, "VALIDATION", "计划无动作条目");
        }
        for (TrainingPlanItem item : planItems) {
            Exercise exercise = exercises.findById(item.exerciseId).orElse(null);
            if (exercise == null || !exercise.enabled) {
                throw new ApiException(422, "VALIDATION", "动作 " + item.exerciseId + " 不可用");
            }
        }
        plan.status = PUBLISHED;
        plan.confirmedBy = coach.id;
        plan.confirmedAt = LocalDateTime.now();
        plans.save(plan);
        return view(plan);
    }

    @Transactional
    public Map<String, Object> discard(Account coach, String id) {
        TrainingPlan plan = requireDraftForCoach(coach, id);
        plan.status = DISCARDED;
        plans.save(plan);
        return view(plan);
    }

    @Transactional
    public Map<String, Object> adoptAsManual(Account coach, String id) {
        TrainingPlan plan = requireDraftForCoach(coach, id);
        if (!AI_STUB.equals(plan.source) && !AI_REAL.equals(plan.source)) {
            throw new ApiException(409, "CONFLICT", "只有 AI 草稿可以转为人工内容");
        }
        plan.source = MANUAL;
        plans.save(plan);
        return view(plan);
    }

    public Map<String, Object> history(Account coach, String studentId) {
        relationships.requireHistoricalCoach(coach, studentId);
        List<Map<String, Object>> list = plans.findByStudentIdOrderByCreatedAtDesc(studentId).stream()
                .map(plan -> {
                    Map<String, Object> planView = view(plan);
                    planView.put("records", records
                            .findByPlanIdAndStudentIdOrderByCreatedAtAsc(plan.id, studentId)
                            .stream().map(RecordService::view).toList());
                    return planView;
                }).toList();
        return Map.of("plans", list);
    }

    public Map<String, Object> studentPlans(Account student) {
        Access.requireRole(student, Roles.STUDENT);
        List<Map<String, Object>> list = plans
                .findByStudentIdAndStatusOrderByTrainingDateDescCreatedAtDesc(student.id, PUBLISHED)
                .stream().map(this::view).toList();
        return Map.of("plans", list);
    }

    public Map<String, Object> studentPlan(Account student, String id) {
        Access.requireRole(student, Roles.STUDENT);
        TrainingPlan plan = plans.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "计划不存在"));
        if (!plan.studentId.equals(student.id) || !PUBLISHED.equals(plan.status)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        return view(plan);
    }

    public TrainingPlan requireDraftForCoach(Account coach, String id) {
        Access.requireRole(coach, Roles.COACH);
        TrainingPlan plan = plans.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "计划不存在"));
        if (!plan.coachId.equals(coach.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        relationships.requireActiveCoach(coach, plan.studentId);
        if (!DRAFT.equals(plan.status)) {
            throw new ApiException(409, "CONFLICT", "计划不是草稿");
        }
        return plan;
    }

    public TrainingPlan createInternal(String coachId, String studentId, LocalDate date,
                                       List<ItemSpec> specs, String source) {
        TrainingPlan plan = new TrainingPlan();
        plan.id = Ids.next("PL");
        plan.studentId = studentId;
        plan.coachId = coachId;
        plan.status = DRAFT;
        plan.source = source;
        plan.trainingDate = date;
        plan.version = plans.findFirstByStudentIdOrderByVersionDesc(studentId)
                .map(p -> p.version + 1).orElse(1);
        plan.createdAt = LocalDateTime.now();
        plans.save(plan);
        saveItems(plan.id, specs);
        return plan;
    }

    private void saveItems(String planId, List<ItemSpec> specs) {
        int order = 0;
        for (ItemSpec spec : specs) {
            TrainingPlanItem item = new TrainingPlanItem();
            item.id = Ids.next("PI");
            item.planId = planId;
            item.exerciseId = spec.exercise.id;
            item.exerciseName = spec.exercise.name;
            item.sets = spec.sets;
            item.reps = spec.reps;
            item.weightKg = spec.weightKg;
            item.sortOrder = order++;
            items.save(item);
        }
    }

    public List<ItemSpec> parseItems(Object raw) {
        if (raw == null) {
            return List.of();
        }
        if (!(raw instanceof List<?> list)) {
            throw new ApiException(400, "VALIDATION", "items 必须是数组");
        }
        List<ItemSpec> specs = new ArrayList<>();
        for (Object entry : list) {
            if (!(entry instanceof Map<?, ?> map)) {
                throw new ApiException(400, "VALIDATION", "动作条目格式不正确");
            }
            String exerciseId = str(map.get("exerciseId"));
            if (exerciseId == null || exerciseId.isBlank()) {
                throw new ApiException(400, "VALIDATION", "动作不能为空");
            }
            Exercise exercise = exercises.findById(exerciseId)
                    .orElseThrow(() -> new ApiException(422, "VALIDATION", "动作 " + exerciseId + " 不存在"));
            if (!exercise.enabled) {
                throw new ApiException(422, "VALIDATION", "动作 " + exerciseId + " 不可用");
            }
            Integer sets = integer(map.get("sets"));
            Integer reps = integer(map.get("reps"));
            Double weight = number(map.get("weightKg"));
            if (sets == null || sets <= 0) {
                throw new ApiException(400, "VALIDATION", "组数必须大于 0");
            }
            if (reps == null || reps <= 0) {
                throw new ApiException(400, "VALIDATION", "次数必须大于 0");
            }
            if (weight == null || weight < 0) {
                throw new ApiException(400, "VALIDATION", "建议重量不能为空且不能为负数");
            }
            specs.add(new ItemSpec(exercise, sets, reps, weight));
        }
        return specs;
    }

    public Map<String, Object> view(TrainingPlan plan) {
        List<Map<String, Object>> itemViews = items.findByPlanIdOrderBySortOrderAsc(plan.id).stream()
                .map(PlanService::itemView).toList();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", plan.id);
        body.put("studentId", plan.studentId);
        body.put("coachId", plan.coachId);
        body.put("status", plan.status);
        body.put("trainingDate", plan.trainingDate);
        body.put("source", plan.source);
        body.put("version", plan.version);
        body.put("confirmedBy", plan.confirmedBy);
        body.put("confirmedAt", plan.confirmedAt);
        body.put("createdAt", plan.createdAt);
        body.put("supersededBy", plan.supersededBy);
        body.put("withdrawnAt", plan.withdrawnAt);
        body.put("realGeneration", AI_REAL.equals(plan.source));
        body.put("items", itemViews);
        return body;
    }

    public static Map<String, Object> itemView(TrainingPlanItem item) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("exerciseId", item.exerciseId);
        body.put("exerciseName", item.exerciseName);
        body.put("sets", item.sets);
        body.put("reps", item.reps);
        body.put("weightKg", item.weightKg);
        return body;
    }

    public static LocalDate parseDate(Object raw) {
        String value = str(raw);
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException ex) {
            throw new ApiException(400, "VALIDATION", "训练日期格式应为 yyyy-MM-dd");
        }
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

    public static class ItemSpec {
        public final Exercise exercise;
        public final int sets;
        public final int reps;
        public final double weightKg;

        public ItemSpec(Exercise exercise, int sets, int reps, double weightKg) {
            this.exercise = exercise;
            this.sets = sets;
            this.reps = reps;
            this.weightKg = weightKg;
        }
    }
}
