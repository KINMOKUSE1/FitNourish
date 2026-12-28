package com.fitnourish.onboarding;

import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import com.fitnourish.plan.PlanService;
import com.fitnourish.profile.ProfileService;
import com.fitnourish.profile.StudentProfileRepository;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 引导填档、身体测量与阶段目标（AC-PRO-01 / AC-PRO-02）。 */
@Service
public class OnboardingService {
    private final BodyMeasurementRepository measurements;
    private final StageGoalRepository goals;
    private final ProfileService profiles;
    private final StudentProfileRepository studentProfiles;
    private final RelationshipService relationships;

    public OnboardingService(BodyMeasurementRepository measurements, StageGoalRepository goals,
                             ProfileService profiles, StudentProfileRepository studentProfiles,
                             RelationshipService relationships) {
        this.measurements = measurements;
        this.goals = goals;
        this.profiles = profiles;
        this.studentProfiles = studentProfiles;
        this.relationships = relationships;
    }

    @Transactional
    public Map<String, Object> onboarding(Account student, Map<String, Object> body) {
        Access.requireRole(student, Roles.STUDENT);
        try {
            profiles.saveStudent(student, student.id, body);
        } catch (ApiException ex) {
            if (ex.status == 422) {
                throw new ApiException(400, "VALIDATION", ex.getMessage());
            }
            throw ex;
        }
        if (body.get("measurement") instanceof Map<?, ?> m) {
            saveMeasurementInternal(student.id, asMap(m));
        }
        if (body.get("stageGoal") instanceof Map<?, ?> g) {
            saveGoalInternal(student.id, asMap(g));
        }
        return summary(student.id);
    }

    @Transactional
    public Map<String, Object> addMeasurement(Account student, Map<String, Object> body) {
        Access.requireRole(student, Roles.STUDENT);
        saveMeasurementInternal(student.id, body);
        return Map.of("measurements", view(measurements.findByStudentIdOrderByMeasuredDateAscCreatedAtAsc(student.id)));
    }

    @Transactional
    public Map<String, Object> addGoal(Account student, Map<String, Object> body) {
        Access.requireRole(student, Roles.STUDENT);
        saveGoalInternal(student.id, body);
        return Map.of("goals", view(goals.findByStudentIdOrderByCreatedAtAsc(student.id)));
    }

    public Map<String, Object> measurementList(Account me, String studentId) {
        requireReader(me, studentId);
        return Map.of("measurements", view(measurements.findByStudentIdOrderByMeasuredDateAscCreatedAtAsc(studentId)));
    }

    public Map<String, Object> goalList(Account me, String studentId) {
        requireReader(me, studentId);
        return Map.of("goals", view(goals.findByStudentIdOrderByCreatedAtAsc(studentId)));
    }

    public Map<String, Object> summaryFor(Account me, String studentId) {
        requireReader(me, studentId);
        return summary(studentId);
    }

    public Map<String, Object> myMeasurements(Account student) {
        Access.requireRole(student, Roles.STUDENT);
        return Map.of("measurements", view(measurements.findByStudentIdOrderByMeasuredDateAscCreatedAtAsc(student.id)));
    }

    public Map<String, Object> myGoals(Account student) {
        Access.requireRole(student, Roles.STUDENT);
        return Map.of("goals", view(goals.findByStudentIdOrderByCreatedAtAsc(student.id)));
    }

    public Map<String, Object> mySummary(Account student) {
        Access.requireRole(student, Roles.STUDENT);
        return summary(student.id);
    }

    private void requireReader(Account me, String studentId) {
        if (Roles.STUDENT.equals(me.role)) {
            Access.requireSelf(me, studentId);
        } else {
            relationships.requireHistoryReader(me, studentId);
        }
    }

    private Map<String, Object> summary(String studentId) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("studentId", studentId);
        body.put("profile", studentProfiles.findByStudentId(studentId).map(ProfileService::studentView).orElse(null));
        body.put("measurements", view(measurements.findByStudentIdOrderByMeasuredDateAscCreatedAtAsc(studentId)));
        body.put("goals", view(goals.findByStudentIdOrderByCreatedAtAsc(studentId)));
        return body;
    }

    private static <T> List<Map<String, Object>> view(List<T> list) {
        return list.stream().map(o -> {
            Map<String, Object> m = new LinkedHashMap<>();
            if (o instanceof BodyMeasurement b) {
                m.put("id", b.id);
                m.put("studentId", b.studentId);
                m.put("measuredDate", b.measuredDate);
                m.put("weightKg", b.weightKg);
                m.put("heightCm", b.heightCm);
                m.put("bodyFatPct", b.bodyFatPct);
                m.put("note", b.note);
                m.put("createdAt", b.createdAt);
            } else if (o instanceof StageGoal g) {
                m.put("id", g.id);
                m.put("studentId", g.studentId);
                m.put("goalText", g.goalText);
                m.put("targetDate", g.targetDate);
                m.put("status", g.status);
                m.put("createdAt", g.createdAt);
            }
            return m;
        }).toList();
    }

    private void saveMeasurementInternal(String studentId, Map<String, Object> body) {
        Double weight = number(body.get("weightKg"));
        Double height = number(body.get("heightCm"));
        Double fat = number(body.get("bodyFatPct"));
        String note = str(body.get("note"));
        if (weight == null && height == null && fat == null && (note == null || note.isBlank())) {
            throw new ApiException(400, "VALIDATION", "身体测量须至少填写一项有效数据");
        }
        if (weight != null && weight <= 0) throw new ApiException(400, "VALIDATION", "体重必须大于 0");
        if (height != null && height <= 0) throw new ApiException(400, "VALIDATION", "身高必须大于 0");
        if (fat != null && (fat < 0 || fat > 100)) throw new ApiException(400, "VALIDATION", "体脂率须在 0 到 100 之间");
        BodyMeasurement entity = new BodyMeasurement();
        entity.id = Ids.next("BM");
        entity.studentId = studentId;
        entity.measuredDate = body.get("measuredDate") == null ? LocalDate.now() : PlanService.parseDate(body.get("measuredDate"));
        entity.weightKg = weight;
        entity.heightCm = height;
        entity.bodyFatPct = fat;
        entity.note = note == null ? null : note.trim();
        measurements.save(entity);
    }

    private void saveGoalInternal(String studentId, Map<String, Object> body) {
        String text = str(body.get("goalText"));
        if (text == null || text.isBlank()) {
            throw new ApiException(400, "VALIDATION", "阶段目标内容不能为空");
        }
        StageGoal entity = new StageGoal();
        entity.id = Ids.next("SG");
        entity.studentId = studentId;
        entity.goalText = text.trim();
        entity.targetDate = body.get("targetDate") == null ? null : PlanService.parseDate(body.get("targetDate"));
        goals.save(entity);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Map<?, ?> raw) {
        return (Map<String, Object>) raw;
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
    private static Double number(Object value) {
        if (value instanceof Number n) return n.doubleValue();
        if (value instanceof String s) {
            try { return Double.parseDouble(s.trim()); } catch (NumberFormatException ignored) { return null; }
        }
        return null;
    }
}
