package com.fitnourish.versioning;

import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Roles;
import com.fitnourish.nutrition.NutritionAdvice;
import com.fitnourish.nutrition.NutritionRepository;
import com.fitnourish.nutrition.NutritionService;
import com.fitnourish.plan.PlanRepository;
import com.fitnourish.plan.PlanService;
import com.fitnourish.plan.TrainingPlan;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 计划替换、撤回与历史版本不可变（AC-VER-01 / AC-VER-02）。
 * 幂等键与守卫：plan_id + published 状态守卫；已终态跳过，不生成新版本。
 */
@Service
public class PlanVersionService {
    public static final String WITHDRAWN = "withdrawn";
    public static final String SUPERSEDED = "superseded";

    private final PlanRepository plans;
    private final PlanService planService;
    private final NutritionRepository nutrition;
    private final NutritionService nutritionService;
    private final RelationshipService relationships;

    public PlanVersionService(PlanRepository plans, PlanService planService,
                              NutritionRepository nutrition, NutritionService nutritionService,
                              RelationshipService relationships) {
        this.plans = plans;
        this.planService = planService;
        this.nutrition = nutrition;
        this.nutritionService = nutritionService;
        this.relationships = relationships;
    }

    @Transactional
    public Map<String, Object> withdrawTraining(Account coach, String id) {
        TrainingPlan plan = requireWritablePublishedTraining(coach, id);
        if (isTerminal(plan.status)) {
            return planService.view(plan);
        }
        plan.status = WITHDRAWN;
        plan.withdrawnAt = LocalDateTime.now();
        plans.save(plan);
        return planService.view(plan);
    }

    @Transactional
    public Map<String, Object> withdrawNutrition(Account coach, String id) {
        NutritionAdvice item = requireWritablePublishedNutrition(coach, id);
        if (isTerminal(item.status)) {
            return nutritionService.view(item);
        }
        item.status = WITHDRAWN;
        item.withdrawnAt = LocalDateTime.now();
        nutrition.save(item);
        return nutritionService.view(item);
    }

    @Transactional
    public Map<String, Object> supersedeTraining(Account coach, String id, Map<String, Object> body) {
        TrainingPlan old = requireWritablePublishedTraining(coach, id);
        if (isTerminal(old.status)) {
            TrainingPlan existing = old.supersededBy == null ? null : plans.findById(old.supersededBy).orElse(null);
            return result(planService.view(old), existing == null ? null : planService.view(existing), true);
        }
        Map<String, Object> createBody = new LinkedHashMap<>();
        createBody.put("trainingDate", body.get("trainingDate"));
        createBody.put("items", body.get("items"));
        Map<String, Object> created = planService.create(coach, old.studentId, createBody);
        Map<String, Object> published = planService.publish(coach, String.valueOf(created.get("id")));

        old.status = SUPERSEDED;
        old.supersededBy = String.valueOf(published.get("id"));
        plans.save(old);
        return result(planService.view(old), published, false);
    }

    @Transactional
    public Map<String, Object> supersedeNutrition(Account coach, String id, Map<String, Object> body) {
        NutritionAdvice old = requireWritablePublishedNutrition(coach, id);
        if (isTerminal(old.status)) {
            NutritionAdvice existing = old.supersededBy == null ? null : nutrition.findById(old.supersededBy).orElse(null);
            return result(nutritionService.view(old), existing == null ? null : nutritionService.view(existing), true);
        }
        Map<String, Object> created = nutritionService.create(coach, old.studentId, body);
        Map<String, Object> published = nutritionService.publish(coach, String.valueOf(created.get("id")));

        old.status = SUPERSEDED;
        old.supersededBy = String.valueOf(published.get("id"));
        nutrition.save(old);
        return result(nutritionService.view(old), published, false);
    }

    public Map<String, Object> versionsForCoach(Account coach, String studentId) {
        relationships.requireHistoryReader(coach, studentId);
        return versions(studentId);
    }

    public Map<String, Object> versionsForStudent(Account student) {
        Access.requireRole(student, Roles.STUDENT);
        return versions(student.id);
    }

    private Map<String, Object> versions(String studentId) {
        List<Map<String, Object>> training = plans.findByStudentIdOrderByCreatedAtDesc(studentId).stream()
                .sorted(Comparator.comparingInt((TrainingPlan p) -> p.version).reversed())
                .map(planService::view).toList();
        List<Map<String, Object>> advice = nutrition.findByStudentIdOrderByCreatedAtDesc(studentId).stream()
                .sorted(Comparator.comparingInt((NutritionAdvice a) -> a.version).reversed())
                .map(NutritionService::view).toList();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("studentId", studentId);
        body.put("trainingPlans", training);
        body.put("nutritionAdvice", advice);
        return body;
    }

    private TrainingPlan requireWritablePublishedTraining(Account coach, String id) {
        Access.requireRole(coach, Roles.COACH);
        TrainingPlan plan = plans.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "计划不存在"));
        if (!plan.coachId.equals(coach.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        relationships.requireActiveCoach(coach, plan.studentId);
        if (!PlanService.PUBLISHED.equals(plan.status) && !isTerminal(plan.status)) {
            throw new ApiException(409, "PLAN_NOT_PUBLISHED", "仅已发布计划可撤回或替换");
        }
        return plan;
    }

    private NutritionAdvice requireWritablePublishedNutrition(Account coach, String id) {
        Access.requireRole(coach, Roles.COACH);
        NutritionAdvice item = nutrition.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "饮食建议不存在"));
        if (!item.coachId.equals(coach.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        relationships.requireActiveCoach(coach, item.studentId);
        if (!NutritionService.PUBLISHED.equals(item.status) && !isTerminal(item.status)) {
            throw new ApiException(409, "PLAN_NOT_PUBLISHED", "仅已发布饮食建议可撤回或替换");
        }
        return item;
    }

    private static boolean isTerminal(String status) {
        return WITHDRAWN.equals(status) || SUPERSEDED.equals(status);
    }

    private static Map<String, Object> result(Map<String, Object> previous, Map<String, Object> current, boolean skipped) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("previous", previous);
        body.put("current", current);
        body.put("skipped", skipped);
        return body;
    }
}
