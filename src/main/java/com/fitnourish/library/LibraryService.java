package com.fitnourish.library;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 管理员动作库/食物库与教练模板编排（AC-LIB-01 / AC-LIB-02）。 */
@Service
public class LibraryService {
    public static final String TRAINING = "TRAINING";
    public static final String NUTRITION = "NUTRITION";
    public static final String ACTIVE = "ACTIVE";
    public static final String DISABLED = "DISABLED";

    private final ExerciseLibraryRepository exercises;
    private final FoodLibraryRepository foods;
    private final PlanTemplateRepository templates;
    private final ObjectMapper mapper;

    public LibraryService(ExerciseLibraryRepository exercises, FoodLibraryRepository foods,
                          PlanTemplateRepository templates, ObjectMapper mapper) {
        this.exercises = exercises;
        this.foods = foods;
        this.templates = templates;
        this.mapper = mapper;
    }

    @Transactional
    public Map<String, Object> createExercise(Account admin, Map<String, Object> body) {
        Access.requireRole(admin, Roles.ADMIN);
        String name = str(body.get("name"));
        if (name == null || name.isBlank()) {
            throw new ApiException(400, "VALIDATION", "动作编码/名称不能为空");
        }
        name = name.trim();
        if (exercises.findByName(name).isPresent()) {
            throw new ApiException(409, "DUPLICATE_CODE", "动作编码已存在");
        }
        ExerciseLibraryItem item = new ExerciseLibraryItem();
        item.id = Ids.next("EL");
        item.name = name;
        item.category = str(body.get("category"));
        item.defaultSets = integer(body.get("defaultSets"));
        item.defaultReps = integer(body.get("defaultReps"));
        item.enabled = true;
        exercises.save(item);
        return view(item);
    }

    @Transactional
    public Map<String, Object> setExerciseEnabled(Account admin, String id, boolean enabled) {
        Access.requireRole(admin, Roles.ADMIN);
        ExerciseLibraryItem item = exercises.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "动作库条目不存在"));
        item.enabled = enabled;
        exercises.save(item);
        return view(item);
    }

    @Transactional
    public Map<String, Object> createFood(Account admin, Map<String, Object> body) {
        Access.requireRole(admin, Roles.ADMIN);
        String name = str(body.get("name"));
        if (name == null || name.isBlank()) {
            throw new ApiException(400, "VALIDATION", "食物编码/名称不能为空");
        }
        name = name.trim();
        if (foods.findByName(name).isPresent()) {
            throw new ApiException(409, "DUPLICATE_CODE", "食物编码已存在");
        }
        FoodLibraryItem item = new FoodLibraryItem();
        item.id = Ids.next("FL");
        item.name = name;
        item.category = str(body.get("category"));
        item.kcalPer100g = number(body.get("kcalPer100g"));
        item.enabled = true;
        foods.save(item);
        return view(item);
    }

    @Transactional
    public Map<String, Object> setFoodEnabled(Account admin, String id, boolean enabled) {
        Access.requireRole(admin, Roles.ADMIN);
        FoodLibraryItem item = foods.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "食物库条目不存在"));
        item.enabled = enabled;
        foods.save(item);
        return view(item);
    }

    public List<Map<String, Object>> exerciseItems(boolean enabledOnly) {
        return (enabledOnly ? exercises.findByEnabledOrderByCreatedAtAsc(true) : exercises.findAll()).stream()
                .map(LibraryService::view).toList();
    }

    public List<Map<String, Object>> foodItems(boolean enabledOnly) {
        return (enabledOnly ? foods.findByEnabledOrderByCreatedAtAsc(true) : foods.findAll()).stream()
                .map(LibraryService::view).toList();
    }

    @Transactional
    public Map<String, Object> createTemplate(Account coach, Map<String, Object> body) {
        Access.requireRole(coach, Roles.COACH);
        String type = str(body.get("type"));
        if (!TRAINING.equals(type) && !NUTRITION.equals(type)) {
            throw new ApiException(400, "VALIDATION", "模板类型须为 TRAINING 或 NUTRITION");
        }
        String title = str(body.get("title"));
        if (title == null || title.isBlank()) {
            throw new ApiException(400, "VALIDATION", "模板标题不能为空");
        }
        List<String> exerciseIds = strings(body.get("exerciseIds"));
        List<String> foodIds = strings(body.get("foodIds"));
        for (String id : exerciseIds) {
            ExerciseLibraryItem item = exercises.findById(id).orElse(null);
            if (item == null || !item.enabled) {
                throw new ApiException(400, "DISABLED_ITEM", "动作库条目不存在或已停用: " + id);
            }
        }
        for (String id : foodIds) {
            FoodLibraryItem item = foods.findById(id).orElse(null);
            if (item == null || !item.enabled) {
                throw new ApiException(400, "DISABLED_ITEM", "食物库条目不存在或已停用: " + id);
            }
        }
        PlanTemplate template = new PlanTemplate();
        template.id = Ids.next("TPL");
        template.coachId = coach.id;
        template.type = type;
        template.title = title.trim();
        template.status = ACTIVE;
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("exerciseIds", exerciseIds);
            payload.put("foodIds", foodIds);
            if (body.get("sets") != null) payload.put("sets", body.get("sets"));
            if (body.get("reps") != null) payload.put("reps", body.get("reps"));
            if (body.get("weightKg") != null) payload.put("weightKg", body.get("weightKg"));
            if (body.get("mealExample") != null) payload.put("mealExample", body.get("mealExample"));
            template.bodyJson = mapper.writeValueAsString(payload);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
        templates.save(template);
        return view(template);
    }

    @Transactional
    public Map<String, Object> setTemplateStatus(Account coach, String id, String status) {
        Access.requireRole(coach, Roles.COACH);
        if (!ACTIVE.equals(status) && !DISABLED.equals(status)) {
            throw new ApiException(400, "VALIDATION", "模板状态须为 ACTIVE 或 DISABLED");
        }
        PlanTemplate template = templates.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "模板不存在"));
        if (!template.coachId.equals(coach.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        template.status = status;
        templates.save(template);
        return view(template);
    }

    public List<Map<String, Object>> templatesOf(Account coach) {
        Access.requireRole(coach, Roles.COACH);
        return templates.findByCoachIdOrderByCreatedAtDesc(coach.id).stream()
                .map(LibraryService::view).toList();
    }

    /** 供 T16 交付前校验模板启用与引用项启用状态。 */
    public void assertTemplateUsable(PlanTemplate template) {
        if (template == null || !ACTIVE.equals(template.status)) {
            throw new ApiException(400, "DISABLED_ITEM", "模板不存在或已停用");
        }
        Map<String, Object> payload = parseBody(template.bodyJson);
        for (String id : strings(payload.get("exerciseIds"))) {
            ExerciseLibraryItem item = exercises.findById(id).orElse(null);
            if (item == null || !item.enabled) {
                throw new ApiException(400, "DISABLED_ITEM", "模板引用了停用动作: " + id);
            }
        }
        for (String id : strings(payload.get("foodIds"))) {
            FoodLibraryItem item = foods.findById(id).orElse(null);
            if (item == null || !item.enabled) {
                throw new ApiException(400, "DISABLED_ITEM", "模板引用了停用食物: " + id);
            }
        }
    }

    public Map<String, Object> parseBody(String bodyJson) {
        if (bodyJson == null || bodyJson.isBlank()) return Map.of();
        try {
            return mapper.readValue(bodyJson, Map.class);
        } catch (Exception ex) {
            return Map.of();
        }
    }

    public static Map<String, Object> view(ExerciseLibraryItem item) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", item.id);
        body.put("name", item.name);
        body.put("category", item.category);
        body.put("defaultSets", item.defaultSets);
        body.put("defaultReps", item.defaultReps);
        body.put("enabled", item.enabled);
        body.put("createdAt", item.createdAt);
        return body;
    }

    public static Map<String, Object> view(FoodLibraryItem item) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", item.id);
        body.put("name", item.name);
        body.put("category", item.category);
        body.put("kcalPer100g", item.kcalPer100g);
        body.put("enabled", item.enabled);
        body.put("createdAt", item.createdAt);
        return body;
    }

    public static Map<String, Object> view(PlanTemplate template) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", template.id);
        body.put("coachId", template.coachId);
        body.put("type", template.type);
        body.put("title", template.title);
        body.put("bodyJson", template.bodyJson);
        body.put("status", template.status);
        body.put("createdAt", template.createdAt);
        return body;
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
        } else if (raw instanceof String s && !s.isBlank()) {
            list.add(s.trim());
        }
        return list;
    }
}
