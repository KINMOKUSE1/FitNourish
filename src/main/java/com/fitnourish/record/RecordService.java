package com.fitnourish.record;

import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import com.fitnourish.nutrition.NutritionAdvice;
import com.fitnourish.nutrition.NutritionRepository;
import com.fitnourish.nutrition.NutritionService;
import com.fitnourish.plan.PlanItemRepository;
import com.fitnourish.plan.PlanRepository;
import com.fitnourish.plan.PlanService;
import com.fitnourish.plan.TrainingPlan;
import com.fitnourish.plan.TrainingPlanItem;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class RecordService {
    public static final String TRAINING = "TRAINING";
    public static final String MEAL = "MEAL";
    public static final String WEIGHT = "WEIGHT";

    private final RecordRepository records;
    private final PlanRepository plans;
    private final PlanItemRepository planItems;
    private final NutritionRepository nutrition;
    private final RelationshipService relationships;

    public RecordService(RecordRepository records, PlanRepository plans, PlanItemRepository planItems,
                         NutritionRepository nutrition, RelationshipService relationships) {
        this.records = records;
        this.plans = plans;
        this.planItems = planItems;
        this.nutrition = nutrition;
        this.relationships = relationships;
    }

    @Transactional
    public Map<String, Object> submitTraining(Account student, Map<String, Object> body) {
        Access.requireRole(student, Roles.STUDENT);
        checkBodyStudent(student, body);
        String planId = str(body.get("planId"));
        if (planId == null || planId.isBlank()) {
            throw new ApiException(400, "VALIDATION", "未选择关联计划");
        }
        String feeling = str(body.get("feeling"));
        if (feeling == null || feeling.isBlank()) {
            throw new ApiException(400, "VALIDATION", "感受不能为空");
        }
        Integer completed = integer(body.get("completedSets"));
        if (completed == null || completed < 0) {
            throw new ApiException(400, "VALIDATION", "完成组数不能为空且不能为负数");
        }
        TrainingPlan plan = plans.findById(planId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "关联计划不存在"));
        if (!plan.studentId.equals(student.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        if (!PlanService.PUBLISHED.equals(plan.status)) {
            throw new ApiException(409, "CONFLICT", "目标内容未发布");
        }
        relationships.requireActiveRelationshipOrThrow(plan.coachId, student.id);
        List<TrainingPlanItem> planItemList = planItems.findByPlanIdOrderBySortOrderAsc(plan.id);
        int required = planItemList.stream().mapToInt(i -> i.sets).sum();
        if (completed > required) {
            throw new ApiException(422, "VALIDATION", "完成组数不能超过要求组数");
        }
        ExecutionRecord record = new ExecutionRecord();
        record.id = Ids.next("REC");
        record.studentId = student.id;
        record.type = TRAINING;
        record.planId = plan.id;
        record.requiredSets = required;
        record.completedSets = completed;
        record.feeling = feeling.trim();
        record.recordDate = date(body.get("recordDate"), LocalDate.now());
        record.planSnapshot = planItemList.stream()
                .map(i -> i.exerciseName + " " + i.sets + "组×" + i.reps + "次 " + trimWeight(i.weightKg) + "kg")
                .reduce((a, b) -> a + "; " + b).orElse("");
        record.createdAt = LocalDateTime.now();
        records.save(record);
        return view(record);
    }

    @Transactional
    public Map<String, Object> submitMeal(Account student, Map<String, Object> body) {
        Access.requireRole(student, Roles.STUDENT);
        checkBodyStudent(student, body);
        String adviceId = str(body.get("adviceId"));
        if (adviceId == null || adviceId.isBlank()) {
            throw new ApiException(400, "VALIDATION", "未选择关联饮食建议");
        }
        String mealTime = str(body.get("mealTime"));
        String text = str(body.get("text"));
        if ((mealTime == null || mealTime.isBlank()) && (text == null || text.isBlank())) {
            throw new ApiException(400, "VALIDATION", "餐次和餐食文字不能为空");
        }
        if (mealTime == null || mealTime.isBlank()) {
            throw new ApiException(400, "VALIDATION", "餐次不能为空");
        }
        if (text == null || text.isBlank()) {
            throw new ApiException(400, "VALIDATION", "餐食文字不能为空");
        }
        NutritionAdvice advice = nutrition.findById(adviceId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "关联饮食建议不存在"));
        if (!advice.studentId.equals(student.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        if (!NutritionService.PUBLISHED.equals(advice.status)) {
            throw new ApiException(409, "CONFLICT", "目标内容未发布");
        }
        relationships.requireActiveRelationshipOrThrow(advice.coachId, student.id);
        ExecutionRecord record = new ExecutionRecord();
        record.id = Ids.next("REC");
        record.studentId = student.id;
        record.type = MEAL;
        record.adviceId = advice.id;
        record.mealTime = mealTime.trim();
        record.mealText = text.trim();
        record.recordDate = date(body.get("recordDate"), LocalDate.now());
        record.createdAt = LocalDateTime.now();
        records.save(record);
        return view(record);
    }

    @Transactional
    public Map<String, Object> submitWeight(Account student, Map<String, Object> body) {
        Access.requireRole(student, Roles.STUDENT);
        checkBodyStudent(student, body);
        LocalDate day = date(body.get("date"), null);
        if (day == null) {
            throw new ApiException(400, "VALIDATION", "日期不能为空");
        }
        Double weight = number(body.get("weightKg"));
        if (weight == null || weight <= 0) {
            throw new ApiException(400, "VALIDATION", "体重必须大于 0");
        }
        ExecutionRecord record = new ExecutionRecord();
        record.id = Ids.next("REC");
        record.studentId = student.id;
        record.type = WEIGHT;
        record.weightKg = weight;
        record.recordDate = day;
        record.createdAt = LocalDateTime.now();
        records.save(record);
        return view(record);
    }

    public Map<String, Object> mine(Account student) {
        Access.requireRole(student, Roles.STUDENT);
        return Map.of("records", records.findByStudentIdOrderByCreatedAtDesc(student.id)
                .stream().map(RecordService::view).toList());
    }

    public Map<String, Object> get(Account requester, String id) {
        ExecutionRecord record = records.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "记录不存在"));
        if (Roles.STUDENT.equals(requester.role)) {
            Access.requireSelf(requester, record.studentId);
        } else if (Roles.COACH.equals(requester.role)) {
            relationships.requireHistoricalCoach(requester, record.studentId);
        } else {
            throw new ApiException(403, "FORBIDDEN", "管理员无权访问私人记录");
        }
        return view(record);
    }

    public Map<String, Object> coachList(Account coach, String studentId) {
        relationships.requireHistoricalCoach(coach, studentId);
        return Map.of("records", records.findByStudentIdOrderByCreatedAtDesc(studentId)
                .stream().map(RecordService::view).toList());
    }

    public static Map<String, Object> view(ExecutionRecord record) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", record.id);
        body.put("studentId", record.studentId);
        body.put("type", record.type);
        body.put("planId", record.planId);
        body.put("adviceId", record.adviceId);
        body.put("requiredSets", record.requiredSets);
        body.put("completedSets", record.completedSets);
        body.put("feeling", record.feeling);
        body.put("mealTime", record.mealTime);
        body.put("mealText", record.mealText);
        body.put("weightKg", record.weightKg);
        body.put("recordDate", record.recordDate);
        body.put("planSnapshot", record.planSnapshot);
        body.put("createdAt", record.createdAt);
        return body;
    }

    private void checkBodyStudent(Account student, Map<String, Object> body) {
        String bodyStudent = str(body.get("studentId"));
        if (bodyStudent != null && !bodyStudent.isBlank() && !bodyStudent.equals(student.id)) {
            throw new ApiException(403, "FORBIDDEN", "不能代他人提交记录");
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
    private static LocalDate date(Object value, LocalDate fallback) {
        String text = str(value);
        if (text == null || text.isBlank()) {
            return fallback;
        }
        try {
            return LocalDate.parse(text.trim());
        } catch (DateTimeParseException ex) {
            throw new ApiException(400, "VALIDATION", "日期格式应为 yyyy-MM-dd");
        }
    }
    private static String trimWeight(double weight) {
        return weight == Math.rint(weight) ? String.valueOf((long) weight) : String.valueOf(weight);
    }
}
