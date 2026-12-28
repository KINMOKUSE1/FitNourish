package com.fitnourish.nutrition;

import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class NutritionService {
    public static final String DRAFT = "draft";
    public static final String PUBLISHED = "published";
    public static final String DISCARDED = "discarded";
    public static final String MANUAL = "manual";
    public static final String AI_STUB = "ai-stub";
    public static final String AI_REAL = "ai-real";

    private final NutritionRepository advice;
    private final RelationshipService relationships;

    public NutritionService(NutritionRepository advice, RelationshipService relationships) {
        this.advice = advice;
        this.relationships = relationships;
    }

    @Transactional
    public Map<String, Object> create(Account coach, String studentId, Map<String, Object> body) {
        relationships.requireActiveCoach(coach, studentId);
        return view(createInternal(coach.id, studentId, str(body.get("goal")),
                str(body.get("body")), str(body.get("mealExample")), MANUAL));
    }

    @Transactional
    public NutritionAdvice createInternal(String coachId, String studentId, String goal,
                                          String body, String mealExample, String source) {
        NutritionAdvice item = new NutritionAdvice();
        item.id = Ids.next("NUT");
        item.studentId = studentId;
        item.coachId = coachId;
        item.status = DRAFT;
        item.goal = goal == null ? "" : goal.trim();
        item.body = body == null ? "" : body.trim();
        item.mealExample = mealExample == null ? "" : mealExample.trim();
        item.source = source;
        item.version = advice.findFirstByStudentIdOrderByVersionDesc(studentId)
                .map(a -> a.version + 1).orElse(1);
        item.createdAt = LocalDateTime.now();
        advice.save(item);
        return item;
    }

    @Transactional
    public Map<String, Object> update(Account coach, String id, Map<String, Object> body) {
        NutritionAdvice item = requireDraftForCoach(coach, id);
        if (body.containsKey("goal")) item.goal = safeTrim(body.get("goal"));
        if (body.containsKey("body")) item.body = safeTrim(body.get("body"));
        if (body.containsKey("mealExample")) item.mealExample = safeTrim(body.get("mealExample"));
        advice.save(item);
        return view(item);
    }

    @Transactional
    public Map<String, Object> publish(Account coach, String id) {
        NutritionAdvice item = requireDraftForCoach(coach, id);
        if (AI_STUB.equals(item.source)) {
            throw new ApiException(409, "CONFLICT", "模拟 AI 草稿不可直接发布，请先转为人工内容");
        }
        if (item.goal == null || item.goal.isBlank()) {
            throw new ApiException(422, "VALIDATION", "饮食目标不能为空");
        }
        if (item.body == null || item.body.isBlank()) {
            throw new ApiException(422, "VALIDATION", "建议正文不能为空");
        }
        item.status = PUBLISHED;
        item.confirmedBy = coach.id;
        item.confirmedAt = LocalDateTime.now();
        advice.save(item);
        return view(item);
    }

    @Transactional
    public Map<String, Object> discard(Account coach, String id) {
        NutritionAdvice item = requireDraftForCoach(coach, id);
        item.status = DISCARDED;
        advice.save(item);
        return view(item);
    }

    @Transactional
    public Map<String, Object> adoptAsManual(Account coach, String id) {
        NutritionAdvice item = requireDraftForCoach(coach, id);
        if (!AI_STUB.equals(item.source) && !AI_REAL.equals(item.source)) {
            throw new ApiException(409, "CONFLICT", "只有 AI 草稿可以转为人工内容");
        }
        item.source = MANUAL;
        advice.save(item);
        return view(item);
    }

    public Map<String, Object> history(Account coach, String studentId) {
        relationships.requireHistoricalCoach(coach, studentId);
        List<Map<String, Object>> list = advice.findByStudentIdOrderByCreatedAtDesc(studentId)
                .stream().map(NutritionService::view).toList();
        return Map.of("nutrition", list);
    }

    public Map<String, Object> studentList(Account student) {
        Access.requireRole(student, Roles.STUDENT);
        List<Map<String, Object>> list = advice
                .findByStudentIdAndStatusOrderByCreatedAtDesc(student.id, PUBLISHED)
                .stream().map(NutritionService::view).toList();
        return Map.of("nutrition", list);
    }

    public Map<String, Object> studentGet(Account student, String id) {
        Access.requireRole(student, Roles.STUDENT);
        NutritionAdvice item = advice.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "饮食建议不存在"));
        if (!item.studentId.equals(student.id) || !PUBLISHED.equals(item.status)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        return view(item);
    }

    public NutritionAdvice requireDraftForCoach(Account coach, String id) {
        Access.requireRole(coach, Roles.COACH);
        NutritionAdvice item = advice.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "饮食建议不存在"));
        if (!item.coachId.equals(coach.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        relationships.requireActiveCoach(coach, item.studentId);
        if (!DRAFT.equals(item.status)) {
            throw new ApiException(409, "CONFLICT", "饮食建议不是草稿");
        }
        return item;
    }

    public static Map<String, Object> view(NutritionAdvice item) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", item.id);
        body.put("studentId", item.studentId);
        body.put("coachId", item.coachId);
        body.put("status", item.status);
        body.put("goal", item.goal);
        body.put("body", item.body);
        body.put("mealExample", item.mealExample);
        body.put("source", item.source);
        body.put("version", item.version);
        body.put("confirmedBy", item.confirmedBy);
        body.put("confirmedAt", item.confirmedAt);
        body.put("createdAt", item.createdAt);
        body.put("supersededBy", item.supersededBy);
        body.put("withdrawnAt", item.withdrawnAt);
        body.put("realGeneration", AI_REAL.equals(item.source));
        return body;
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
    private static String safeTrim(Object value) { return value == null ? "" : String.valueOf(value).trim(); }
}
